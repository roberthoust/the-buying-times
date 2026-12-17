// "Best X for a use" pages (/best/headphones-for-travel), built from the
// hand-reviewed use tags in src/data/finder.json. A page exists only for a
// use with at least MIN_USE_PICKS published verdicts whose "Best for" line
// supports it, ranked by verdict score. No AI and nothing written by hand
// about a product: every sentence comes from its verdict. Pure functions of
// the data they are given, so they can be tested without a build (and used
// by the sitemap script and the IndexNow cron).
import { computeVerdict } from './score.js';

export const MIN_USE_PICKS = 3;

export const bestUseSlug = (type, use) => `${type}-for-${use.page || use.id}`;

const scoreOf = (v) => v.computed?.score ?? -1;

// Every use of every product type, with its published picks (best first) and
// whether it has enough for a page.
export function bestUseCandidates(mapping, verdicts) {
  const list = verdicts.map((v) => (v.computed ? v : { ...v, computed: computeVerdict(v) }));
  const out = [];
  for (const [type, t] of Object.entries(mapping)) {
    if (type.startsWith('_')) continue;
    for (const use of t.uses) {
      const picks = list
        .filter((v) => v.subcategory === type && use.picks[v.slug] !== undefined && v.verdict.bestFor[use.picks[v.slug]])
        .sort((a, b) => scoreOf(b) - scoreOf(a) || a.productName.localeCompare(b.productName))
        .map((v) => ({ v, bestFor: v.verdict.bestFor[use.picks[v.slug]] }));
      out.push({ slug: bestUseSlug(type, use), type, useId: use.id, label: use.label, for: use.for || use.label.toLowerCase(), picks, live: picks.length >= MIN_USE_PICKS });
    }
  }
  return out;
}

export const bestUsePages = (mapping, verdicts) => bestUseCandidates(mapping, verdicts).filter((c) => c.live);

// The newest "updated" date among a page's picks.
export const pageUpdated = (page) => page.picks.map((p) => p.v.updated || p.v.published || '').sort().pop();
