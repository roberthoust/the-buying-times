// The product finder (/finder): product type -> main use -> priority -> the
// top 1 to 3 published verdicts. The uses of each type are a fixed list
// (src/data/finder.json); how well each product fits each use is the AI
// ranking approved in /admin (src/data/useFit/<type>.json, see bestUse.js).
// Pure functions of the data they are given, so they can be tested without a build.
import { ratedFor } from './bestUse.js';
import { MIN_PICK_FIT } from './useFitSchema.js';

export const MIN_FINDER_VERDICTS = 3;
export const MAX_RESULTS = 3;

// No prices (we have no price source we may show), so there is no "best
// value" option: it can't be honest without prices.
export const PRIORITIES = [
  { id: 'overall', label: 'Best overall', explain: 'Best fit for your use first, then the highest Buying Verdict score: expert reviews, owner opinions and reliability together.' },
  { id: 'owners', label: 'Owners like it most', explain: 'Best fit for your use first, then the highest share of positive owner opinions.' },
  { id: 'reliable', label: 'Fewest reliability problems', explain: 'Best fit for your use first, then the fewest durability problems reported by more than one source.' },
];

const scoreOf = (v) => v.computed?.score ?? -1;
const SORTS = {
  overall: (a, b) => scoreOf(b) - scoreOf(a),
  owners: (a, b) => (b.owners?.positiveShare ?? -1) - (a.owners?.positiveShare ?? -1) || scoreOf(b) - scoreOf(a),
  reliable: (a, b) => (a.owners?.reliabilityDeductions ?? 0) - (b.owners?.reliabilityDeductions ?? 0) || scoreOf(b) - scoreOf(a),
};

const picksFor = (useFits, verdicts, type, useId) => ratedFor(useFits, verdicts, type, useId).filter((r) => r.fit >= MIN_PICK_FIT);

// Product types the finder offers: in the mapping, with at least
// MIN_FINDER_VERDICTS published verdicts and an approved ranking. Uses with no pick are left out.
export function finderTypes(mapping, useFits, verdicts) {
  return Object.entries(mapping)
    .filter(([key]) => !key.startsWith('_'))
    .map(([slug, t]) => ({
      slug,
      question: t.question,
      count: verdicts.filter((v) => v.subcategory === slug).length,
      uses: t.uses.filter((u) => picksFor(useFits, verdicts, slug, u.id).length),
    }))
    .filter((t) => t.count >= MIN_FINDER_VERDICTS && t.uses.length);
}

// The products that fit the use, best fit first, then by the chosen priority,
// each with the first reason it fits.
export function findProducts(mapping, useFits, verdicts, { type, use, priority = 'overall' }) {
  const t = finderTypes(mapping, useFits, verdicts).find((x) => x.slug === type);
  if (!t?.uses.some((x) => x.id === use)) return [];
  const sort = SORTS[priority] || SORTS.overall;
  return picksFor(useFits, verdicts, type, use)
    .sort((a, b) => b.fit - a.fit || sort(a.v, b.v))
    .slice(0, MAX_RESULTS)
    .map((r) => ({ v: r.v, fit: r.fit, reason: r.reasons[0].text }));
}
