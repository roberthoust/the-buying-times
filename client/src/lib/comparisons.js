// Published comparison articles (src/data/comparisons/*.json).
// Only articles whose two products both have a live verdict are shown.
import { getVerdict } from './verdicts';

const files = import.meta.glob('../data/comparisons/*.json', { eager: true, import: 'default' });

const all = Object.values(files)
  .filter((c) => getVerdict(c.a) && getVerdict(c.b))
  .sort((x, y) => (y.published || '').localeCompare(x.published || ''));

export const getAllComparisons = () => all;
export const getComparison = (slug) => all.find((c) => c.slug === slug);
// Articles that include this product, for links from its verdict page.
export const comparisonsFor = (verdictSlug) => all.filter((c) => c.a === verdictSlug || c.b === verdictSlug);
// The other product in an article, seen from one side.
export const otherSide = (c, verdictSlug) => getVerdict(c.a === verdictSlug ? c.b : c.a);
// The verdicts of both sides, keyed by slug (what comparisonSchema's helpers take).
export const sidesOf = (c) => ({ [c.a]: getVerdict(c.a), [c.b]: getVerdict(c.b) });
