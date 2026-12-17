// The product finder (/finder): product type -> main use -> priority -> the
// top 1 to 3 published verdicts. Use tags come from a hand-made mapping file
// (src/data/finder.json) that points each pick at one of the verdict's own
// "Best for" lines, so nothing is generated at runtime. Pure functions of the
// data they are given, so they can be tested without a build.

export const MIN_FINDER_VERDICTS = 3;
export const MAX_RESULTS = 3;

// No prices (we have no price source we may show), so there is no "best
// value" option: it can't be honest without prices.
export const PRIORITIES = [
  { id: 'overall', label: 'Best overall', explain: 'Highest Buying Verdict score: expert reviews, owner opinions and reliability together.' },
  { id: 'owners', label: 'Owners like it most', explain: 'Highest share of positive owner opinions.' },
  { id: 'reliable', label: 'Fewest reliability problems', explain: 'Fewest durability problems reported by more than one source, then the higher score.' },
];

const scoreOf = (v) => v.computed?.score ?? -1;
const SORTS = {
  overall: (a, b) => scoreOf(b) - scoreOf(a),
  owners: (a, b) => (b.owners?.positiveShare ?? -1) - (a.owners?.positiveShare ?? -1) || scoreOf(b) - scoreOf(a),
  reliable: (a, b) => (a.owners?.reliabilityDeductions ?? 0) - (b.owners?.reliabilityDeductions ?? 0) || scoreOf(b) - scoreOf(a),
};

// Product types the finder offers: in the mapping and with at least
// MIN_FINDER_VERDICTS published verdicts. Uses with no published pick are left out.
export function finderTypes(mapping, verdicts) {
  return Object.entries(mapping)
    .filter(([key]) => !key.startsWith('_'))
    .map(([slug, t]) => {
      const live = verdicts.filter((v) => v.subcategory === slug);
      const has = new Set(live.map((v) => v.slug));
      return { slug, question: t.question, count: live.length, uses: t.uses.filter((u) => Object.keys(u.picks).some((s) => has.has(s))) };
    })
    .filter((t) => t.count >= MIN_FINDER_VERDICTS);
}

// The matching verdicts, best first for the chosen priority, each with the
// "Best for" line that made it a match.
export function findProducts(mapping, verdicts, { type, use, priority = 'overall' }) {
  const t = finderTypes(mapping, verdicts).find((x) => x.slug === type);
  const u = t?.uses.find((x) => x.id === use);
  if (!u) return [];
  const sort = SORTS[priority] || SORTS.overall;
  return verdicts
    .filter((v) => v.subcategory === type && u.picks[v.slug] !== undefined && v.verdict.bestFor[u.picks[v.slug]])
    .sort(sort)
    .slice(0, MAX_RESULTS)
    .map((v) => ({ v, bestFor: v.verdict.bestFor[u.picks[v.slug]].text }));
}

// Mapping mistakes (unknown verdict, missing "Best for" line, wrong product
// type), for the tests. Picks of verdicts that aren't published are allowed.
export function finderProblems(mapping, verdicts) {
  const bySlug = new Map(verdicts.map((v) => [v.slug, v]));
  const problems = [];
  for (const [type, t] of Object.entries(mapping)) {
    if (type.startsWith('_')) continue;
    for (const u of t.uses) {
      for (const [slug, i] of Object.entries(u.picks)) {
        const v = bySlug.get(slug);
        if (!v) continue;
        if (v.subcategory !== type) problems.push(`${type}/${u.id}: ${slug} is a ${v.subcategory}`);
        if (!v.verdict.bestFor[i]) problems.push(`${type}/${u.id}: ${slug} has no "Best for" line ${i}`);
      }
    }
  }
  return problems;
}
