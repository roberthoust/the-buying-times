// "Related reading" at the end of verdict, comparison and problems pages, built
// only from what is published. A verdict page gets the product's "common
// problems" page, comparison articles that include it, the "Best" guide for its
// type, and the best-scored other verdicts of that type.
// Pure functions of the data they are given, so they can be tested without a build.
export const MAX_RELATED_VERDICTS = 2;
export const MAX_RELATED_COMPARISONS = 4;

const byScore = (a, b) => (b.computed.score ?? -1) - (a.computed.score ?? -1) || a.productName.localeCompare(b.productName);

export function relatedReading(v, { verdicts = [], comparisons = [], guides = [], problems = [] }) {
  const bySlug = new Map(verdicts.map((x) => [x.slug, x]));
  return {
    problems: problems.find((p) => p.slug === v.slug) || null,
    comparisons: comparisons
      .filter((c) => (c.a === v.slug || c.b === v.slug) && bySlug.has(c.a) && bySlug.has(c.b))
      .map((c) => ({ slug: c.slug, other: bySlug.get(c.a === v.slug ? c.b : c.a) })),
    guide: guides.find((g) => g.slug === v.subcategory) || null,
    verdicts: verdicts
      .filter((x) => x.slug !== v.slug && x.subcategory && x.subcategory === v.subcategory)
      .sort(byScore)
      .slice(0, MAX_RELATED_VERDICTS),
  };
}

export const hasRelated = (r) => Boolean(r.problems) || r.comparisons.length > 0 || Boolean(r.guide) || r.verdicts.length > 0;

const withNames = (c, bySlug) => ({ slug: c.slug, a: bySlug.get(c.a), b: bySlug.get(c.b) });

// A comparison page: the problems pages of its two products, and other
// comparisons with either one, taken from each side in turn so that both
// products are represented.
export function relatedToComparison(c, { verdicts = [], comparisons = [], problems = [] }) {
  const bySlug = new Map(verdicts.map((x) => [x.slug, x]));
  const others = comparisons.filter((x) => x.slug !== c.slug && bySlug.has(x.a) && bySlug.has(x.b));
  const sides = [c.a, c.b].map((slug) => others.filter((x) => x.a === slug || x.b === slug));
  const picked = new Map();
  for (let i = 0; i < Math.max(sides[0].length, sides[1].length); i++) {
    for (const x of [sides[0][i], sides[1][i]]) {
      if (x && picked.size < MAX_RELATED_COMPARISONS) picked.set(x.slug, withNames(x, bySlug));
    }
  }
  return {
    problems: [c.a, c.b].filter((slug) => bySlug.has(slug) && problems.some((p) => p.slug === slug)).map((slug) => bySlug.get(slug)),
    comparisons: [...picked.values()],
  };
}

// A problems page: the comparisons that include its product.
export function relatedToProblems(p, { verdicts = [], comparisons = [] }) {
  const bySlug = new Map(verdicts.map((x) => [x.slug, x]));
  return {
    problems: [],
    comparisons: comparisons
      .filter((c) => (c.a === p.slug || c.b === p.slug) && bySlug.has(c.a) && bySlug.has(c.b))
      .slice(0, MAX_RELATED_COMPARISONS)
      .map((c) => withNames(c, bySlug)),
  };
}
