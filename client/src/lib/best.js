import { getAllVerdicts } from './verdicts';
import { getAllComparisons } from './comparisons';
import { subcategoryName } from './site';

// "Best X" guides are built from the verdicts alone: any product type with
// at least MIN_PRODUCTS published verdicts gets a page at /best/<subcategory>,
// ranked by verdict score. Nothing here is written by hand or by AI, so a
// guide changes on its own when a verdict is published, updated or removed.
export const MIN_PRODUCTS = 2;

const byScore = (a, b) => (b.computed.score ?? -1) - (a.computed.score ?? -1) || a.productName.localeCompare(b.productName);

function build() {
  const groups = new Map();
  for (const v of getAllVerdicts()) {
    if (!v.subcategory) continue;
    if (!groups.has(v.subcategory)) groups.set(v.subcategory, []);
    groups.get(v.subcategory).push(v);
  }
  return [...groups.entries()]
    .filter(([, list]) => list.length >= MIN_PRODUCTS)
    .map(([slug, list]) => {
      const verdicts = [...list].sort(byScore);
      const slugs = new Set(verdicts.map((v) => v.slug));
      return {
        slug,
        category: verdicts[0].category,
        name: subcategoryName(verdicts[0].category, slug),
        verdicts,
        updated: verdicts.map((v) => v.updated || v.published).sort().pop(),
        comparisons: getAllComparisons().filter((c) => slugs.has(c.a) && slugs.has(c.b)),
      };
    })
    .sort((a, b) => b.verdicts.length - a.verdicts.length || a.name.localeCompare(b.name));
}

const guides = build();

export const getBestGuides = () => guides;
export const getBestGuide = (slug) => guides.find((g) => g.slug === slug);
export const bestGuideFor = (v) => guides.find((g) => g.slug === v.subcategory);

// The first sentence of a "Best for" line, for the quick-picks table.
export function shortBestFor(v) {
  const text = v.verdict.bestFor?.[0]?.text || '';
  const first = text.match(/^.*?[.!?](\s|$)/);
  return (first ? first[0] : text).trim();
}
