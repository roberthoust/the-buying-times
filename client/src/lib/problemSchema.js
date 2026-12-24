// One schema for every "common problems" article (/problems/<verdict-slug>).
// Used by the build check (scripts/validateVerdicts.js), the writer and the
// admin API. An article is written from ONE published verdict only, so every
// claim cites that verdict's own source ids, and every number in it must
// already be in the verdict.
import { z } from 'zod';
import { claimsOfProblems } from './problemRefs.js';
import { MIN_EXPERTS, MIN_OWNER_OPINIONS, computeVerdict } from './score.js';

export { citedProblemSources, claimsOfProblems, EXPERTS_SAW } from './problemRefs.js';

// A verdict needs at least this many complaints and problems-over-time
// entries, combined, before a problems article is worth writing.
export const MIN_PROBLEM_ENTRIES = 3;

export const ProblemsSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  headline: z.string().min(1),
  summary: z.string().min(1),
  titleTopics: z.array(z.string().min(1).max(20)).min(1).max(2),
  problems: z.array(z.object({
    heading: z.string().min(1),
    text: z.string().min(1),
    owners: z.string().nullable(),
    whoItMatters: z.string().min(1),
    experts: z.enum(['yes', 'mixed', 'no', 'not-covered']),
    expertNote: z.string().nullable(),
    sources: z.array(z.string()).min(1),
  })).min(2),
  bottomLine: z.string().min(1),
  published: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  updated: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

// Why a verdict can't get a problems article yet (empty means it can): it must
// pass the publish gate's evidence minimums and list enough problems.
export function problemsGate(v) {
  const c = computeVerdict(v);
  const reasons = [];
  if (c.expertCount < MIN_EXPERTS) reasons.push(`only ${c.expertCount} scored expert reviews (need ${MIN_EXPERTS})`);
  if (c.ownerCount < MIN_OWNER_OPINIONS) reasons.push(`only ${c.ownerCount} owner opinions (need ${MIN_OWNER_OPINIONS})`);
  const entries = (v.owners?.complaints?.length || 0) + (v.owners?.problemsOverTime?.length || 0);
  if (entries < MIN_PROBLEM_ENTRIES) reasons.push(`only ${entries} complaints and problems listed (need ${MIN_PROBLEM_ENTRIES})`);
  return reasons;
}

export const FIRST_PERSON = /\b(I|I've|I'm|I'd|my|me|we tested|we tried|our testing|hands-on (?:test|testing|tests|review|time|use|experience))\b/i;
export const unquoted = (text) => text.replace(/"[^"]*"|“[^”]*”/g, ' ');
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
export const digitsIn = (text) => (String(text).match(/\d+(?:[.,]\d+)?/g) || []).map((n) => n.replace(',', ''));
// Numbers written as digits or words ("about six owners" -> 6).
const countsIn = (text) => [
  ...digitsIn(text).map(Number),
  ...(String(text).toLowerCase().match(new RegExp(`\\b(${WORDS.join('|')})\\b`, 'g')) || []).map((w) => WORDS.indexOf(w)),
];

// The verdict's own words (not its links, ids or dates), for number checks.
export function verdictWords(verdict) {
  const words = (x) => (x ? [x.heading, x.topic, x.text, x.label, x.value].filter(Boolean).join(' ') : '');
  return [verdict.productName, verdict.title, verdict.verdict.summary, verdict.experts.summary, verdict.owners.summary,
    ...verdict.verdict.bestFor, ...verdict.verdict.skipIf, ...verdict.experts.points, ...verdict.owners.praises,
    ...verdict.owners.complaints, ...verdict.owners.problemsOverTime, ...(verdict.disagreements || []), ...verdict.specs]
    .map((x) => (typeof x === 'string' ? x : words(x))).join(' ');
}

// Problems that stop an article from being published. `verdict` is the
// published verdict it was written from (or null when it isn't live).
// With { numbers: false } (the build check) the number and wording checks
// are skipped, so a verdict update can't stop the whole site from building;
// they run again whenever an article is approved.
export function problemsArticleProblems(p, verdict, file = p?.slug, { numbers = true } = {}) {
  const parsed = ProblemsSchema.safeParse(p);
  if (!parsed.success) return parsed.error.issues.map((i) => `${file}: ${i.path.join('.') || 'file'}: ${i.message}`);
  if (!verdict) return [`${file}: ${p.slug} has no published verdict`];
  if (verdict.slug !== p.slug) return [`${file}: slug should be ${verdict.slug}`];
  const problems = [];
  const ids = new Set(verdict.sources.map((s) => s.id));
  for (const claim of claimsOfProblems(p)) {
    for (const id of claim.sources) {
      if (!ids.has(id)) problems.push(`${file}: ${claim.where} cites "${id}", which isn't a source of the verdict`);
    }
  }
  if (!numbers) return problems;
  // No invented numbers: owner counts must be counts the verdict states, and
  // any other number must appear somewhere in the verdict.
  const ownerText = [verdict.owners.summary, ...verdict.owners.complaints, ...verdict.owners.problemsOverTime, ...verdict.owners.praises, ...(verdict.disagreements || [])]
    .map((x) => (typeof x === 'string' ? x : x.text)).join(' ');
  const ownerCounts = new Set(countsIn(ownerText));
  const allDigits = new Set(digitsIn(verdictWords(verdict)));
  p.problems.forEach((x, i) => {
    if (x.owners) {
      for (const n of countsIn(x.owners)) {
        if (!ownerCounts.has(n)) problems.push(`${file}: problems[${i}] says "${x.owners}", but the verdict states no count of ${n} owners`);
      }
    }
  });
  const written = [p.headline, p.summary, p.bottomLine, ...p.problems.flatMap((x) => [x.heading, x.text, x.whoItMatters, x.expertNote || ''])].join(' ');
  for (const n of new Set(digitsIn(written))) {
    if (!allDigits.has(n)) problems.push(`${file}: the number ${n} isn't in the verdict`);
  }
  if (FIRST_PERSON.test(unquoted(written))) problems.push(`${file}: first-person or testing claim in AI-written text`);
  return problems;
}
