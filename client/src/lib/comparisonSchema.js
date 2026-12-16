// One schema for every comparison article ("X vs Y"). Used by the build check
// (scripts/validateVerdicts.js), the comparison writer and the admin API.
// An article is written only from two published verdicts, so every claim
// cites sources of those verdicts: "a:e1" is source e1 of verdict A.
import { z } from 'zod';
import { claimsOf, parseRef } from './comparisonRefs.js';

export { citedSources, claimsOf, parseRef } from './comparisonRefs.js';

const Claim = z.object({ text: z.string().min(1), sources: z.array(z.string()).min(1) });

export const ComparisonSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+-vs-[a-z0-9-]+$/),
  a: z.string().regex(/^[a-z0-9-]+$/),
  b: z.string().regex(/^[a-z0-9-]+$/),
  headline: z.string().min(1),
  summary: z.string().min(1),
  winner: z.enum(['a', 'b', 'depends']),
  chooseA: z.array(Claim).min(1),
  chooseB: z.array(Claim).min(1),
  rounds: z.array(z.object({ heading: z.string().min(1), winner: z.enum(['a', 'b', 'tie']), text: z.string().min(1), sources: z.array(z.string()).min(1) })).min(2),
  bottomLine: z.string().min(1),
  published: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  updated: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const comparisonSlug = (a, b) => `${a}-vs-${b}`;

// Problems that stop an article from being published. `verdicts` maps a slug
// to its published verdict; both products must be live, and every citation
// must name a source those verdicts list.
export function comparisonProblems(c, verdicts, file = c?.slug) {
  const parsed = ComparisonSchema.safeParse(c);
  if (!parsed.success) return parsed.error.issues.map((i) => `${file}: ${i.path.join('.') || 'file'}: ${i.message}`);
  const problems = [];
  if (c.a === c.b) problems.push(`${file}: compares a product with itself`);
  if (c.slug !== comparisonSlug(c.a, c.b)) problems.push(`${file}: slug should be ${comparisonSlug(c.a, c.b)}`);
  const sides = { a: verdicts[c.a], b: verdicts[c.b] };
  for (const side of ['a', 'b']) if (!sides[side]) problems.push(`${file}: ${c[side]} has no published verdict`);
  if (problems.length) return problems;
  const ids = { a: new Set(sides.a.sources.map((s) => s.id)), b: new Set(sides.b.sources.map((s) => s.id)) };
  for (const claim of claimsOf(c)) {
    for (const ref of claim.sources) {
      const r = parseRef(ref);
      if (!r || !ids[r.side].has(r.id)) problems.push(`${file}: ${claim.where} cites "${ref}", which isn't a source of either verdict`);
    }
  }
  return problems;
}
