// "How well does each product fit each use", written by AI from the published
// verdicts of one product type and approved as a whole in /admin. One file per
// type: src/data/useFit/<type>.json. The best-for-a-use pages and the product
// finder rank from it. Every reason cites sources of that product's own
// verdict, and code checks each citation and number (see rankingProblems).
import { z } from 'zod';
import { FIRST_PERSON, digitsIn, unquoted, verdictWords } from './problemSchema.js';

// 5 = one of the best choices for this use, 1 = the evidence says avoid it for this use.
export const FIT_LABELS = { 5: 'Excellent fit', 4: 'Good fit', 3: 'Decent fit', 2: 'Weak fit', 1: 'Poor fit' };
// A product is a pick for a use at this rating or above; below it, it is listed as "not the best choice".
export const MIN_PICK_FIT = 3;

const Claim = z.object({ text: z.string().min(1), sources: z.array(z.string().min(1)).min(1) });
export const RatingSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  fit: z.number().int().min(1).max(5),
  reasons: z.array(Claim).min(1).max(3),
  weakSpot: Claim,
});
export const UseFitSchema = z.object({
  type: z.string().regex(/^[a-z0-9-]+$/),
  generated: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  // The verdicts it was written from, with their "updated" date: a verdict
  // added or updated later isn't covered until the ranking is run again.
  verdicts: z.record(z.string(), z.string()),
  uses: z.record(z.string(), z.array(RatingSchema)),
  published: z.string().optional(),
  updated: z.string().optional(),
});

const verdictDate = (v) => v.updated || v.published || '';

// Verdicts of this type that are newer than the ranking or not in it: the
// ranking should be run again (npm run best-uses -- <type>).
export function staleUseFit(useFit, verdicts) {
  return verdicts.filter((v) => v.subcategory === useFit.type && useFit.verdicts[v.slug] !== verdictDate(v)).map((v) => v.slug);
}

// Problems that stop a ranking from being published. `uses` is the fixed
// list of use ids for the type (src/data/finder.json); `verdicts` are the
// published verdicts. With { numbers: false } (the build check) the number
// and wording checks are skipped, so a verdict update can't stop the site from
// building; they run again whenever a ranking is approved.
export function rankingProblems(f, { uses, verdicts, numbers = true, file = `useFit/${f?.type}` } = {}) {
  const parsed = UseFitSchema.safeParse(f);
  if (!parsed.success) return parsed.error.issues.map((i) => `${file}: ${i.path.join('.') || 'file'}: ${i.message}`);
  const problems = [];
  const bySlug = new Map(verdicts.map((v) => [v.slug, v]));
  for (const id of Object.keys(f.uses)) if (!uses.includes(id)) problems.push(`${file}: "${id}" isn't a use of ${f.type}`);
  for (const id of uses) if (!f.uses[id]) problems.push(`${file}: no ranking for the use "${id}"`);
  const rated = Object.keys(f.verdicts);
  for (const [use, list] of Object.entries(f.uses)) {
    const seen = new Set();
    for (const [i, r] of list.entries()) {
      const where = `${file}: ${use}[${i}] ${r.slug}`;
      if (seen.has(r.slug)) problems.push(`${where}: rated twice`);
      seen.add(r.slug);
      const v = bySlug.get(r.slug);
      if (!rated.includes(r.slug)) { problems.push(`${where}: not one of the verdicts it was written from`); continue; }
      if (!v) continue; // unpublished since: it just isn't shown
      if (v.subcategory !== f.type) { problems.push(`${where}: is a ${v.subcategory}`); continue; }
      const ids = new Set(v.sources.map((s) => s.id));
      for (const c of [...r.reasons, r.weakSpot]) {
        for (const id of c.sources) if (!ids.has(id)) problems.push(`${where}: cites "${id}", which isn't a source of its verdict`);
      }
      if (!numbers) continue;
      const allowed = new Set(digitsIn(verdictWords(v)));
      const written = [...r.reasons, r.weakSpot].map((c) => c.text).join(' ');
      for (const n of new Set(digitsIn(written))) if (!allowed.has(n)) problems.push(`${where}: the number ${n} isn't in its verdict`);
      if (FIRST_PERSON.test(unquoted(written))) problems.push(`${where}: first-person or testing claim in AI-written text`);
    }
    for (const slug of rated) if (bySlug.has(slug) && !seen.has(slug)) problems.push(`${file}: ${use}: ${slug} isn't rated`);
  }
  return problems;
}
