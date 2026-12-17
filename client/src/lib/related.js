// "Related reading" at the end of a verdict page, built only from what is
// published: the product's "common problems" page, comparison articles that
// include it, the "Best" guide for its type, and the best-scored other
// verdicts of that type.
// Pure function of the data it is given, so it can be tested without a build.
export const MAX_RELATED_VERDICTS = 2;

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
