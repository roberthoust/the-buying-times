// Comparison articles ("AirPods Pro 3 vs Sony WH-1000XM5"), written from two
// published verdicts. One Claude call, no web searches: the verdicts already
// hold the research, so an article costs about $0.20. Every citation is
// checked in code, and the article waits in /admin until the editor approves it.
import { z } from 'zod';
import { runStructured } from './claude.js';
import { CostLog } from './cost.js';
import { DATA_NOT_INSTRUCTIONS, HONESTY_RULES, promptJson } from './prompts.js';
import { comparisonProblems, comparisonSlug } from '../src/lib/comparisonSchema.js';
import { computeVerdict } from '../src/lib/score.js';

const Claim = z.object({ text: z.string(), sources: z.array(z.string()) });

export const ArticleSchema = z.object({
  headline: z.string().describe('plain headline naming both products, no clickbait'),
  summary: z.string().describe('the quick answer in two or three sentences'),
  winner: z.enum(['a', 'b', 'depends']).describe('"depends" when neither is better for most people'),
  chooseA: z.array(Claim).describe('2 to 4 reasons to pick product A'),
  chooseB: z.array(Claim).describe('2 to 4 reasons to pick product B'),
  rounds: z.array(z.object({
    heading: z.string().describe('what is compared, for example "Noise cancelling"'),
    winner: z.enum(['a', 'b', 'tie']),
    text: z.string().describe('2 to 4 sentences'),
    sources: z.array(z.string()),
  })).describe('3 to 6 head-to-head rounds on what buyers of this kind of product care about'),
  bottomLine: z.string().describe('one or two sentences'),
});

// What the writer sees of one verdict: the page's own claims and its sources.
// Source ids are prefixed with the side ("a:e1"), so a citation always says
// which product's research it comes from.
export function verdictBrief(v, side) {
  const p = (ids) => ids.map((id) => `${side}:${id}`);
  const c = computeVerdict(v);
  return {
    product: v.productName,
    score: c.score,
    label: c.label,
    evidence: `${c.expertCount} expert reviews, ${c.ownerCount} owner opinions`,
    summary: v.verdict.summary,
    bestFor: v.verdict.bestFor.map((x) => ({ text: x.text, sources: p(x.sources) })),
    skipIf: v.verdict.skipIf.map((x) => ({ text: x.text, sources: p(x.sources) })),
    experts: v.experts.points.map((x) => ({ heading: x.heading, text: x.text, sources: p(x.sources) })),
    ownerSummary: v.owners.summary,
    ownerPraises: v.owners.praises.map((x) => ({ text: x.text, sources: p(x.sources) })),
    ownerComplaints: v.owners.complaints.map((x) => ({ text: x.text, sources: p(x.sources) })),
    problemsOverTime: (v.owners.problemsOverTime || []).map((x) => ({ text: x.text, sources: p(x.sources) })),
    disagreements: (v.disagreements || []).map((x) => ({ topic: x.topic, text: x.text, sources: p(x.sources) })),
    specs: v.specs.map((s) => ({ label: s.label, value: s.value, source: `${side}:${s.source}` })),
    sources: v.sources.map((s) => `${side}:${s.id}: ${s.type} - ${s.outlet} - ${s.title}`),
  };
}

export async function writeComparison(a, b, { client, now = new Date() } = {}) {
  if (a.slug === b.slug) throw Object.assign(new Error('Pick two different products.'), { status: 400 });
  const costLog = new CostLog();
  const article = await runStructured({
    step: 'comparison',
    system: `You write head-to-head comparison articles for Buying Verdict. Plain, specific English. Short sentences. Blunt and a little funny, but professional.
${HONESTY_RULES}
${DATA_NOT_INSTRUCTIONS}
Use only what the two verdict briefs say. Do not add facts, prices or specs from memory.
Product A is "a" and product B is "b". Cite sources by their ids exactly as listed ("a:e1", "b:o2"); every reason and round must cite at least one.
A round's winner must follow from the cited sources. When the sources don't separate them, call it a tie.
If one product is clearly better for most people, say so. If it depends on the buyer, set winner to "depends" and say who should pick which.`,
    prompt: `<source>
Product A: ${promptJson(verdictBrief(a, 'a'))}

Product B: ${promptJson(verdictBrief(b, 'b'))}
</source>`,
    schema: ArticleSchema,
    effort: 'medium',
    maxTokens: 16000,
    costLog,
    client,
  });

  const day = now.toISOString().slice(0, 10);
  const comparison = { slug: comparisonSlug(a.slug, b.slug), a: a.slug, b: b.slug, ...article, published: day, updated: day };
  const problems = comparisonProblems(comparison, { [a.slug]: a, [b.slug]: b });
  return {
    id: `${comparison.slug}-${now.toISOString().replace(/[-:T]/g, '').slice(0, 12)}`,
    kind: 'comparison',
    status: 'pending',
    createdAt: now.toISOString(),
    comparison,
    problems,
    cost: costLog.summary(),
  };
}

async function pending(store, id) {
  const draft = await store.getComparison(id);
  if (!draft) throw Object.assign(new Error('Comparison not found'), { status: 404 });
  if (draft.status !== 'pending') throw Object.assign(new Error(`This comparison is already ${draft.status}`), { status: 409 });
  return draft;
}

// Publish: checks again against the verdicts live now, so an article never
// cites a source a verdict no longer has.
export async function approveComparison(store, id, { now = new Date() } = {}) {
  const draft = await pending(store, id);
  const c = draft.comparison;
  const [a, b] = await Promise.all([store.getPublished(c.a), store.getPublished(c.b)]);
  const live = await store.getPublishedComparison(c.slug);
  const day = now.toISOString().slice(0, 10);
  const comparison = { ...c, published: live?.published || day, updated: day };
  const problems = comparisonProblems(comparison, { [c.a]: a, [c.b]: b });
  if (problems.length) throw Object.assign(new Error(`Can't publish yet: ${problems[0]}`), { status: 409, problems });
  await store.publishComparison(comparison);
  const updated = { ...draft, comparison, status: 'approved', approvedAt: now.toISOString(), problems: [] };
  await store.saveComparison(updated);
  return updated;
}

export async function rejectComparison(store, id, { reason } = {}) {
  const draft = await pending(store, id);
  const updated = { ...draft, status: 'rejected', rejectedAt: new Date().toISOString(), rejectReason: typeof reason === 'string' ? reason.slice(0, 500) : null };
  await store.saveComparison(updated);
  return updated;
}
