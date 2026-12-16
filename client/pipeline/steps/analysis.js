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
    sentiment: z.enum(['positive', 'negative', 'mixed']),
  })),
});

export async function classifyComments(comments, productName, { costLog, client } = {}) {
  const results = [];
  for (let i = 0; i < comments.length; i += BATCH) {
    const batch = comments.slice(i, i + BATCH);
    const body = batch.map((c) => `<comment id="${c.id}">${c.text.replace(/</g, '‹')}</comment>`).join('\n');
    const out = await runStructured({
      step: 'analysis-classify-comments',
      system: `You classify YouTube comments about the ${productName}. ${DATA_NOT_INSTRUCTIONS}
An owner opinion is a comment where the writer describes their own experience owning or using this exact product (for example "I've had mine for a year and the battery still lasts all day"). Questions, jokes, comments about the video or presenter, plans to buy, and opinions about other products are NOT owner opinions.
Return only the owner opinions: each one's id and its sentiment toward the product. Leave every other comment out.`,
      prompt: body,
      schema: CommentClassSchema,
      model: READ_MODEL,
      effort: 'low',
      maxTokens: 16000,
      costLog,
      client,
    });
    const owners = new Map(out.ownerOpinions.map((o) => [o.id, o.sentiment]));
    // Ids the model made up are ignored: only comments in this batch count.
    results.push(...batch.map((c) => ({ id: c.id, isOwnerOpinion: owners.has(c.id), sentiment: owners.get(c.id) || 'mixed' })));
  }
  return results;
}

const Theme = z.object({ point: z.string(), commentIds: z.array(z.string()), videoIds: z.array(z.string()) });
export const AnalysisSchema = z.object({
  ownerPraises: z.array(Theme),
  ownerComplaints: z.array(Theme),
  ownerProblemsOverTime: z.array(Theme),
  reliabilityConcern: z.enum(['none', 'minor', 'repeated']).describe('repeated = the same durability problem reported by more than one owner'),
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
