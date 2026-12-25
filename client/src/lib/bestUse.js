// "Best X for a use" pages (/best/headphones-for-travel). The uses of each
// product type are a fixed list (src/data/finder.json). How well each reviewed
// product fits each use is written by AI from the published verdicts' own
// research and approved in /admin (src/data/useFit/<type>.json, see
// useFitSchema.js): a 1-5 rating with cited reasons and a weak spot. Picks are
// ranked by that rating, then by the overall score. A use is shown only with at
// least MIN_USE_PICKS picks: on its own page if the product type has
// "usePages": true in finder.json, otherwise as a section of /best/<type>.
// With few products of a type, separate pages would only repeat the same ones
// in another order. Pure functions of the data they are given, so they can be
// tested without a build (and used by the IndexNow cron).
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
// better), the products rated below that, whether it has enough picks to be
// shown (`shown`), whether it has its own page (`live`), and its address.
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
      const slug = bestUseSlug(type, use);
      const shown = picks.length >= MIN_USE_PICKS;
      const ownPage = t.usePages === true;
      out.push({ slug, path: ownPage ? `/best/${slug}` : `/best/${type}#${slug}`, type, useId: use.id, label: use.label, for: use.for || use.label.toLowerCase(), picks, notFor, reviewed, rankedOn, shown, live: shown && ownPage });
    }
  }
  return out;
}

// Every use shown on the site, and those with a page of their own.
export const shownUses = (mapping, useFits, verdicts) => bestUseCandidates(mapping, useFits, verdicts).filter((c) => c.shown);
export const bestUsePages = (mapping, useFits, verdicts) => shownUses(mapping, useFits, verdicts).filter((c) => c.live);

// One numbered source list for every use shown on a page, in the order the
// claims cite them. `number` is keyed by "<verdict slug>-<source id>".
export function numberUseSources(uses) {
  const sources = [];
  const number = {};
  for (const { v, reasons, weakSpot } of uses.flatMap((u) => [...u.picks, ...u.notFor])) {
    for (const id of [...reasons, weakSpot].flatMap((c) => c.sources)) {
      const key = `${v.slug}-${id}`;
      const source = v.sources.find((s) => s.id === id);
      if (source && !number[key]) {
        sources.push({ key, source, product: v.productName });
        number[key] = sources.length;
      }
    }
  }
  return { sources, number };
}

// The uses grouped by product type, in the order they come: [{ type, pages }].
export function groupByType(pages) {
  const groups = new Map();
  for (const p of pages) groups.set(p.type, [...(groups.get(p.type) || []), p]);
  return [...groups].map(([type, list]) => ({ type, pages: list }));
}

// Where one product is ranked: the uses that list it as a pick, with its
// position there, best position first. Products a use lists as "not the best
// choice" have no rank, so that use is left out.
export const ranksForProduct = (pages, slug) => pages
  .map((page) => ({ page, rank: page.picks.findIndex((p) => p.slug === slug) + 1, total: page.picks.length }))
  .filter((r) => r.rank > 0)
  .sort((a, b) => a.rank - b.rank);

// The newest of the ranking's date and its picks' "updated" dates.
export const pageUpdated = (page, useFit) => [useFit?.updated || useFit?.generated || '', ...page.picks.map((p) => p.v.updated || p.v.published || '')].sort().pop();
