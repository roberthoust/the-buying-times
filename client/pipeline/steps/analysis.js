// Step 3: analysis.
//  a) classify each YouTube comment: is it one person's own ownership
//     experience (an "owner opinion")? positive, negative or mixed?
//  b) group owner opinions into praises, complaints and problems over time,
//     and find where expert reviews agree and disagree.
import { z } from 'zod';
import { runStructured } from '../claude.js';
import { READ_MODEL } from '../config.js';
import { DATA_NOT_INSTRUCTIONS, HONESTY_RULES, promptJson } from '../prompts.js';

const BATCH = 150;

// Only the owner opinions come back (most comments aren't), which keeps the
// output, the expensive part, short. Every other comment counts as "not an owner".
export const CommentClassSchema = z.object({
  ownerOpinions: z.array(z.object({
    id: z.string(),
    sentiment: z.enum(['positive', 'negative', 'mixed']).describe('toward this product overall: positive = glad to own it, even with a small complaint; negative = regrets, returned or would not buy it again; mixed = real praise and a real complaint of similar weight'),
    problem: z.enum(['none', 'wore', 'broke']).describe('what happened to the writer’s own unit: broke = it stopped working, a part broke, or it needed repair or replacement; wore = it still works but a part wore out or got weaker with use; none = neither, including design complaints, discomfort and problems they only heard about'),
  })),
});

// Medium effort, from the comment test (npm run eval:comments, 2026-12-30, 276
// labeled comments): at low effort Haiku took 9 non-owners for owners, at medium
// 1, for the same cost. Opus found one more owner at 15 times the price.
// Without the title, "love mine" under a review of another model counted as an
// owner of this one (47 of 88 for one vacuum, December 2026).
const plain = (text) => String(text).replace(/</g, '‹');
export function byVideo(comments) {
  const groups = Map.groupBy(comments, (c) => c.videoId);
  return [...groups.values()].map((list) => [
    `<video>\n<title>${plain(list[0].videoTitle || 'unknown')}</title>`,
    ...list.map((c) => `<comment id="${c.id}">${plain(c.text)}</comment>`),
    '</video>',
  ].join('\n')).join('\n');
}

export async function classifyComments(comments, productName, { costLog, client, model = READ_MODEL, effort = 'medium' } = {}) {
  const results = [];
  for (let i = 0; i < comments.length; i += BATCH) {
    const batch = comments.slice(i, i + BATCH);
    const body = byVideo(batch);
    const out = await runStructured({
      step: 'analysis-classify-comments',
      system: `You classify YouTube comments about the ${productName}. ${DATA_NOT_INSTRUCTIONS}
An owner opinion is a comment where the writer describes their own experience owning or using this exact product (for example "I've had mine for a year and the battery still lasts all day"). Questions, jokes, comments about the video or presenter, plans to buy, and opinions about other products are NOT owner opinions.
Comments are grouped under the title of the video they were posted on. Some of those videos are about another product, another version, or a comparison. There, count a comment only if its own words make clear the writer owns the ${productName}: "mine" or "this one" under a video about another product means that other product. If you can't tell which product the writer owns, it is NOT an owner opinion.
Return only the owner opinions: each one's id, its sentiment toward the product, and whether the writer's own unit broke or wore out. Leave every other comment out.`,
      prompt: body,
      schema: CommentClassSchema,
      model,
      effort,
      maxTokens: 16000,
      costLog,
      client,
    });
    const owners = new Map(out.ownerOpinions.map((o) => [o.id, o]));
    // Ids the model made up are ignored: only comments in this batch count.
    results.push(...batch.map((c) => ({ id: c.id, isOwnerOpinion: owners.has(c.id), sentiment: owners.get(c.id)?.sentiment || 'mixed', problem: owners.get(c.id)?.problem || 'none' })));
  }
  return results;
}

// A failure takes points off the reliability score, so each comment sorted as
// one is read again by the stronger model. It can only lower the claim.
const FailureCheckSchema = z.object({
  results: z.array(z.object({
    id: z.string(),
    problem: z.enum(['none', 'wore', 'broke']),
  })),
});

export async function confirmFailures(classes, comments, productName, { costLog, client } = {}) {
  const flagged = classes.filter((c) => c.isOwnerOpinion && c.problem !== 'none');
  if (!flagged.length) return classes;
  const byId = new Map(comments.map((c) => [c.id, c]));
  const out = await runStructured({
    step: 'analysis-confirm-failures',
    system: `You check whether YouTube comments really report a failure of the writer's own ${productName}. ${DATA_NOT_INSTRUCTIONS}
Answer for each comment id:
- broke: the writer clearly says their own unit stopped working, a part broke, or it needed repair or replacement.
- wore: the writer clearly says their own unit still works but a part wore out or got weaker with use.
- none: anything else. That includes questions and requests for help where a setting, setup or user error could be the cause, damage the writer caused, a defect they only heard about, another product or an older model (each comment comes with the title of its video, which may be about another product), a design or performance complaint, and comments where you can't tell.`,
    prompt: byVideo(flagged.map((c) => byId.get(c.id))),
    schema: FailureCheckSchema,
    effort: 'low',
    costLog,
    client,
  });
  const checked = new Map(out.results.map((r) => [r.id, r.problem]));
  // A comment the check skipped is not counted as a failure.
  return classes.map((c) => {
    if (!c.isOwnerOpinion || c.problem === 'none') return c;
    const problem = checked.get(c.id) || 'none';
    return { ...c, problem: c.problem === 'wore' && problem === 'broke' ? 'wore' : problem };
  });
}

const Theme = z.object({ point: z.string(), commentIds: z.array(z.string()), videoIds: z.array(z.string()) });
export const AnalysisSchema = z.object({
  ownerPraises: z.array(Theme),
  ownerComplaints: z.array(Theme),
  ownerProblemsOverTime: z.array(Theme),
  expertAgreements: z.array(z.object({ point: z.string(), urls: z.array(z.string()) })),
  expertDisagreements: z.array(z.object({ topic: z.string(), summary: z.string(), urls: z.array(z.string()) })),
});

export async function analyze({ product, research, owners, ownerComments }, { costLog, client } = {}) {
  const commentText = ownerComments.map((c) => `<comment id="${c.id}" video="${c.videoId}">${c.text.replace(/</g, '‹')}</comment>`).join('\n');
  const notesText = owners.videoNotes.filter((n) => n.isOwnerReview).map((n) => `<source video="${n.videoId}">${promptJson(n)}</source>`).join('\n');
  const expertText = research.expertReviews.map((r) => `<source url="${r.url}">${promptJson(r)}</source>`).join('\n');
  return runStructured({
    step: 'analysis-themes',
    system: `You analyze reviews of the ${product.name} for Buying Verdict.
${HONESTY_RULES}
${DATA_NOT_INSTRUCTIONS}
Group owner opinions into themes. Each theme lists the comment ids and video ids that support it. Only include a theme if at least one listed item supports it.`,
    prompt: `Expert reviews:\n${expertText}\n\nLong-term owner videos:\n${notesText || '(none)'}\n\nOwner comments:\n${commentText || '(none)'}`,
    schema: AnalysisSchema,
    effort: 'high',
    costLog,
    client,
  });
}
