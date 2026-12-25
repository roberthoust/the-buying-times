// "Common problems" articles ("Sony WH-1000XM6 problems: what owners and
// experts report"), written from ONE published verdict. One Claude call, no
// web searches: the verdict already holds the research, so an article costs
// about $0.10. Every citation and number is checked in code, and the article
// waits in /admin until it is approved.
import { checkNotOnHold } from './hold.js';
import { z } from 'zod';
import { runStructured } from './claude.js';
import { CostLog } from './cost.js';
import { DATA_NOT_INSTRUCTIONS, HONESTY_RULES, promptJson } from './prompts.js';
import { problemsArticleProblems, problemsGate } from '../src/lib/problemSchema.js';
import { computeVerdict } from '../src/lib/score.js';

export const ProblemsArticleSchema = z.object({
  headline: z.string().describe('plain headline, for example "Sony WH-1000XM6 problems: what owners and experts report"'),
  summary: z.string().describe('two or three sentences: the problems that come up most, and how serious they look from the sources'),
  titleTopics: z.array(z.string()).describe('the 1 or 2 most reported problems as 1-3 lowercase words each, for the page title, for example ["comfort", "touch controls"]'),
  problems: z.array(z.object({
    heading: z.string().describe('the problem in a few words, for example "Shallow ear cups"'),
    text: z.string().describe('what the problem is and what owners describe, 2 to 4 sentences'),
    owners: z.string().nullable().describe('how many owners mention it, using ONLY a count the brief states, worded like the brief ("about 14 owners", "three owners"); null when the brief gives no count'),
    whoItMatters: z.string().describe('one sentence: which buyers should care'),
    experts: z.enum(['yes', 'mixed', 'no', 'not-covered']).describe('"yes" if expert points in the brief note the same issue, "mixed" if experts disagree, "no" if experts cover the topic and did not find it, "not-covered" if expert points say nothing about it'),
    expertNote: z.string().nullable().describe('one sentence on what the experts said, or null'),
    sources: z.array(z.string()).describe('source ids from the brief, exactly as listed, at least one'),
  })).describe('3 to 7 problems, most reported first'),
  bottomLine: z.string().describe('one or two sentences: who these problems should put off, and who can ignore them'),
});

// What the writer sees: the verdict's owner complaints and problems, the
// expert points and disagreements, and its source list. Source ids are the
// verdict's own ("o1", "e2").
export function problemsBrief(v) {
  const c = computeVerdict(v);
  const claim = (x) => ({ text: x.text, sources: x.sources });
  return {
    product: v.productName,
    score: c.score,
    label: c.label,
    ownerOpinions: c.ownerCount,
    expertReviews: c.expertCount,
    ownerSummary: v.owners.summary,
    ownerComplaints: v.owners.complaints.map(claim),
    problemsOverTime: (v.owners.problemsOverTime || []).map(claim),
    skipIf: v.verdict.skipIf.map(claim),
    expertPoints: v.experts.points.map((x) => ({ heading: x.heading, text: x.text, sources: x.sources })),
    disagreements: (v.disagreements || []).map((x) => ({ topic: x.topic, text: x.text, sources: x.sources })),
    sources: v.sources.map((s) => `${s.id}: ${s.type} - ${s.outlet} - ${s.title}`),
  };
}

export async function writeProblems(v, { client, now = new Date() } = {}) {
  const reasons = problemsGate(v);
  if (reasons.length) throw Object.assign(new Error(`Not enough evidence for a problems page: ${reasons.join('; ')}.`), { status: 400, reasons });
  const costLog = new CostLog();
  const article = await runStructured({
    step: 'problems',
    system: `You write "common problems" articles for Buying Verdict: what owners and experts report going wrong with one product. Plain, specific English. Short sentences. Calm and fair, not alarmist.
${HONESTY_RULES}
${DATA_NOT_INSTRUCTIONS}
Use only what the verdict brief says. Do not add facts, specs, fixes, workarounds, warranty or return terms, failure rates or percentages from memory.
Owner counts: only use a count the brief states for that problem, in the brief's own wording ("about 14 owners"). Never add up counts or make one up; if the brief gives none, set owners to null.
Do not write any number that is not in the brief.
Cite sources by their ids exactly as listed ("o1", "e2"); every problem must cite at least one.
These come from owner comments and videos plus expert reviews, not from testing or failure statistics: never call a problem common, rare or widespread beyond what the brief says.`,
    prompt: `<source>
Verdict brief: ${promptJson(problemsBrief(v))}
</source>`,
    schema: ProblemsArticleSchema,
    effort: 'medium',
    maxTokens: 12000,
    costLog,
    client,
  });

  const day = now.toISOString().slice(0, 10);
  const problems = { slug: v.slug, ...article, published: day, updated: day };
  return {
    id: `${v.slug}-${now.toISOString().replace(/[-:T]/g, '').slice(0, 12)}`,
    kind: 'problems',
    status: 'pending',
    createdAt: now.toISOString(),
    problems,
    issues: problemsArticleProblems(problems, v),
    cost: costLog.summary(),
  };
}

async function pending(store, id) {
  const draft = await store.getProblems(id);
  if (!draft) throw Object.assign(new Error('Problems page not found'), { status: 404 });
  if (draft.status !== 'pending') throw Object.assign(new Error(`This problems page is already ${draft.status}`), { status: 409 });
  return draft;
}

// Publish: checks again against the verdict live now, so an article never
// cites a source or a count the verdict no longer has.
export async function approveProblems(store, id, { now = new Date() } = {}) {
  const draft = await pending(store, id);
  checkNotOnHold(draft);
  const p = draft.problems;
  const [verdict, live] = await Promise.all([store.getPublished(p.slug), store.getPublishedProblems(p.slug)]);
  const day = now.toISOString().slice(0, 10);
  const problems = { ...p, published: live?.published || day, updated: day };
  const issues = problemsArticleProblems(problems, verdict);
  if (issues.length) throw Object.assign(new Error(`Can't publish yet: ${issues[0]}`), { status: 409, problems: issues });
  await store.publishProblems(problems);
  const updated = { ...draft, problems, status: 'approved', approvedAt: now.toISOString(), issues: [] };
  await store.saveProblems(updated);
  return updated;
}

export async function rejectProblems(store, id, { reason } = {}) {
  const draft = await pending(store, id);
  const updated = { ...draft, status: 'rejected', rejectedAt: new Date().toISOString(), rejectReason: typeof reason === 'string' ? reason.slice(0, 500) : null };
  await store.saveProblems(updated);
  return updated;
}
