// "Best X for a use" pages (/best/headphones-for-travel). The uses of each
// product type are a fixed list (src/data/finder.json). How well each reviewed
// product fits each use is written by AI from the published verdicts' own
// research and approved in /admin (src/data/useFit/<type>.json, see
// useFitSchema.js): a 1-5 rating with cited reasons and a weak spot. Picks are
// ranked by that rating, then by the overall score. A page exists only for a
// use with at least MIN_USE_PICKS picks. Pure functions of the data they are
// given, so they can be tested without a build (and used by the sitemap
// script and the IndexNow cron).
import { computeVerdict } from './score.js';
import { MIN_PICK_FIT } from './useFitSchema.js';

export const MIN_USE_PICKS = 3;

export const bestUseSlug = (type, use) => `${type}-for-${use.page || use.id}`;

const scoreOf = (v) => v.computed?.score ?? -1;

// Ratings for one use of one type, joined to the published verdicts (best first).
export function ratedFor(useFits, verdicts, type, useId) {
  const f = useFits.find((x) => x.type === type);
  const list = verdicts.map((v) => (v.computed ? v : { ...v, computed: computeVerdict(v) }));
  const bySlug = new Map(list.filter((v) => v.subcategory === type).map((v) => [v.slug, v]));
  return (f?.uses[useId] || [])
    .filter((r) => bySlug.has(r.slug))
    .map((r) => ({ ...r, v: bySlug.get(r.slug) }))
    .sort((a, b) => b.fit - a.fit || scoreOf(b.v) - scoreOf(a.v) || a.v.productName.localeCompare(b.v.productName));
}

// Every use of every product type, with its picks (rated MIN_PICK_FIT or
// better), the products rated below that, and whether it has enough picks for a page.
export function bestUseCandidates(mapping, useFits, verdicts) {
  const out = [];
  for (const [type, t] of Object.entries(mapping)) {
    if (type.startsWith('_')) continue;
    const f = useFits.find((x) => x.type === type);
    const rankedOn = f?.updated || f?.generated || null;
    const reviewed = ratedFor(useFits, verdicts, type, t.uses[0]?.id).length;
    for (const use of t.uses) {
      const rated = ratedFor(useFits, verdicts, type, use.id);
      const picks = rated.filter((r) => r.fit >= MIN_PICK_FIT);
      const notFor = rated.filter((r) => r.fit < MIN_PICK_FIT);
      out.push({ slug: bestUseSlug(type, use), type, useId: use.id, label: use.label, for: use.for || use.label.toLowerCase(), picks, notFor, reviewed, rankedOn, live: picks.length >= MIN_USE_PICKS });
    }
  }
  return out;
}

export const bestUsePages = (mapping, useFits, verdicts) => bestUseCandidates(mapping, useFits, verdicts).filter((c) => c.live);

// The pages grouped by product type, in the order they come: [{ type, pages }].
export function groupByType(pages) {
  const groups = new Map();
  for (const p of pages) groups.set(p.type, [...(groups.get(p.type) || []), p]);
  return [...groups].map(([type, list]) => ({ type, pages: list }));
}

// Where one product is ranked: the pages that list it as a pick, with its
// position there, best position first. Products a page lists as "not the best
// choice" have no rank, so that page is left out.
export const ranksForProduct = (pages, slug) => pages
  .map((page) => ({ page, rank: page.picks.findIndex((p) => p.slug === slug) + 1, total: page.picks.length }))
  .filter((r) => r.rank > 0)
  .sort((a, b) => a.rank - b.rank);

// The newest of the ranking's date and its picks' "updated" dates.
export const pageUpdated = (page, useFit) => [useFit?.updated || useFit?.generated || '', ...page.picks.map((p) => p.v.updated || p.v.published || '')].sort().pop();
