// "How well does each product fit each use": one Claude call per product type
// reads the research behind every published verdict of that type and rates
// each product for each use on the type's fixed list (src/data/finder.json),
// with 1 to 3 cited reasons and a weak spot. No web searches: the verdicts
// already hold the research. Code checks every citation and number, and the
// ranking waits in /admin until the editor approves or rejects it as a whole.
// The best-for-a-use pages and the product finder rank from it.
import { z } from 'zod';
import { runStructured } from './claude.js';
import { CostLog, claudeCost } from './cost.js';
import { WRITE_MODEL } from './config.js';
import { DATA_NOT_INSTRUCTIONS, HONESTY_RULES, promptJson } from './prompts.js';
import { computeVerdict } from '../src/lib/score.js';
import { rankingProblems } from '../src/lib/useFitSchema.js';

const claim = (x) => ({ text: x.text, sources: x.sources });

// What the AI reads for one product: the verdict's research, with the
// verdict's own source ids ("e1", "o3").
export function productBrief(v) {
  const c = computeVerdict(v);
  return {
    slug: v.slug,
    product: v.productName,
    overallScore: c.score,
    overallLabel: c.label,
    expertReviews: c.expertCount,
    ownerOpinions: c.ownerCount,
    verdictSummary: v.verdict.summary,
    bestFor: v.verdict.bestFor.map(claim),
    skipIf: v.verdict.skipIf.map(claim),
    expertPoints: v.experts.points.map((x) => ({ heading: x.heading, text: x.text, sources: x.sources })),
    ownerSummary: v.owners.summary,
    ownerPraises: v.owners.praises.map(claim),
    ownerComplaints: v.owners.complaints.map(claim),
    problemsOverTime: (v.owners.problemsOverTime || []).map(claim),
    disagreements: (v.disagreements || []).map((x) => ({ topic: x.topic, text: x.text, sources: x.sources })),
    specs: v.specs.map((s) => `${s.label}: ${s.value} [${s.source}]`),
    sources: v.sources.map((s) => `${s.id}: ${s.type} - ${s.outlet} - ${s.title}`),
  };
}

export function rankingPrompt(type, uses, verdicts) {
  return `<source>
Product type: ${type}
Uses to rate (id: what it means): ${promptJson(uses.map((u) => `${u.id}: ${u.label}`))}
Products: ${promptJson(verdicts.map(productBrief))}
</source>`;
}

const SYSTEM = `You rank products for Buying Verdict's "best for a use" pages: for each use, how well each reviewed product fits it, judged only from the research in its verdict (expert reviews and owner opinions).
${HONESTY_RULES}
${DATA_NOT_INSTRUCTIONS}
Rate every product for every use, 1 to 5:
5 = one of the best choices for this use, with clear support in the expert points or owner reports
4 = a good choice for this use
3 = fine for this use, but with a real drawback or only thin evidence
2 = a weak choice: the evidence points to drawbacks that matter for this use
1 = the evidence says to avoid it for this use
Judge the use, not the product overall. The overall score is there for context only: a lower-scored product can be the best fit for one use, and a high-scored one can be a poor fit. Compare the products with each other: do not give everything 4 or 5.
A product's evidence about a use can be thin. Then say so in the weak spot and do not rate it above 3.
Reasons: 1 to 3 short sentences on why it fits this use (or why it doesn't, for a 1 or 2), each citing that product's own source ids exactly as listed in its brief. Never cite another product's sources.
Weak spot: one honest sentence on its main drawback for this use, citing its sources.
Use only what the briefs say. Do not add facts, specs, prices or numbers from memory. Do not write any number that is not in that product's brief.`;

// The answer's shape. Ids are limited to this run's products and uses.
function answerSchema(slugs, useIds) {
  const Claim = z.object({ text: z.string(), sources: z.array(z.string()).describe('source ids from this product\'s brief') });
  return z.object({
    uses: z.array(z.object({
      use: z.enum(useIds),
      ratings: z.array(z.object({
        slug: z.enum(slugs),
        fit: z.number().int().describe('1 to 5'),
        reasons: z.array(Claim).describe('1 to 3 reasons'),
        weakSpot: Claim,
      })).describe('one rating for every product'),
    })).describe('one entry for every use'),
  });
}

// A rough price before calling: prompt tokens from its length, plus an
// allowance for the answer. Used to stop a run before it passes its budget.
export function estimateUsd(prompt, { products, uses, model = WRITE_MODEL }) {
  const inputTokens = Math.ceil((SYSTEM.length + prompt.length) / 3.2);
  const outputTokens = products * uses * 130 + 4000;
  return claudeCost(model, { input_tokens: inputTokens, output_tokens: outputTokens });
}

const verdictDate = (v) => v.updated || v.published || '';

export async function writeUseFit(type, uses, verdicts, { client, model = WRITE_MODEL, now = new Date() } = {}) {
  const list = verdicts.filter((v) => v.subcategory === type).sort((a, b) => a.slug.localeCompare(b.slug));
  if (list.length < 2) throw Object.assign(new Error(`Only ${list.length} published ${type} verdict: nothing to rank.`), { status: 400 });
  const costLog = new CostLog();
  const answer = await runStructured({
    step: 'best-uses',
    system: SYSTEM,
    prompt: rankingPrompt(type, uses, list),
    schema: answerSchema(list.map((v) => v.slug), uses.map((u) => u.id)),
    model,
    effort: 'medium',
    maxTokens: 24000,
    costLog,
    client,
  });

  const day = now.toISOString().slice(0, 10);
  const useFit = {
    type,
    generated: day,
    verdicts: Object.fromEntries(list.map((v) => [v.slug, verdictDate(v)])),
    uses: Object.fromEntries(answer.uses.map((u) => [u.use, u.ratings.map((r) => ({ slug: r.slug, fit: r.fit, reasons: r.reasons.map(claim), weakSpot: claim(r.weakSpot) }))])),
  };
  return {
    id: `${type}-${now.toISOString().replace(/[-:T]/g, '').slice(0, 12)}`,
    kind: 'usefit',
    status: 'pending',
    createdAt: now.toISOString(),
    model,
    useFit,
    issues: rankingProblems(useFit, { uses: uses.map((u) => u.id), verdicts: list }),
    cost: costLog.summary(),
  };
}

async function pending(store, id) {
  const draft = await store.getUseFit(id);
  if (!draft) throw Object.assign(new Error('Ranking not found'), { status: 404 });
  if (draft.status !== 'pending') throw Object.assign(new Error(`This ranking is already ${draft.status}`), { status: 409 });
  return draft;
}

// Publish: checks again against the verdicts live now (and approved ones
// waiting to go live), so a ranking never cites a source a verdict no longer has.
export async function approveUseFit(store, id, { uses, now = new Date() } = {}) {
  const draft = await pending(store, id);
  const f = draft.useFit;
  const verdicts = (await Promise.all(Object.keys(f.verdicts).map((slug) => store.getPublished(slug)))).filter(Boolean);
  const live = await store.getPublishedUseFit(f.type);
  const day = now.toISOString().slice(0, 10);
  const useFit = { ...f, published: live?.published || day, updated: day };
  const issues = rankingProblems(useFit, { uses, verdicts });
  if (issues.length) throw Object.assign(new Error(`Can't publish yet: ${issues[0]}`), { status: 409, problems: issues });
  await store.publishUseFit(useFit);
  const updated = { ...draft, useFit, status: 'approved', approvedAt: now.toISOString(), issues: [] };
  await store.saveUseFit(updated);
  return updated;
}

export async function rejectUseFit(store, id, { reason } = {}) {
  const draft = await pending(store, id);
  const updated = { ...draft, status: 'rejected', rejectedAt: new Date().toISOString(), rejectReason: typeof reason === 'string' ? reason.slice(0, 500) : null };
  await store.saveUseFit(updated);
  return updated;
}
