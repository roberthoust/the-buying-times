// Pages written from a verdict (comparisons, "common problems" articles and
// best-for rankings) cite its sources by id: "o4". A rebuilt verdict numbers
// its sources again, so those citations can point at nothing (which fails the
// site's build) or at a different source. This works out which pages a new
// version of a verdict would break, and what an update must hold back.
import { claimsOf, parseRef } from '../src/lib/comparisonRefs.js';
import { claimsOfProblems } from '../src/lib/problemRefs.js';

export const PAGE_KINDS = ['comparison', 'problems', 'usefit'];

// { verdictSlug: Set(source ids) } for one page.
export function citationsOf({ kind, data }) {
  const out = new Map();
  const add = (slug, id) => out.set(slug, (out.get(slug) || new Set()).add(id));
  if (kind === 'comparison') {
    for (const claim of claimsOf({ chooseA: [], chooseB: [], rounds: [], ...data })) {
      for (const ref of claim.sources) {
        const r = parseRef(ref);
        if (r) add(data[r.side], r.id);
      }
    }
  } else if (kind === 'problems') {
    for (const claim of claimsOfProblems({ problems: [], ...data })) for (const id of claim.sources) add(data.slug, id);
  } else if (kind === 'usefit') {
    for (const list of Object.values(data.uses || {})) {
      for (const r of list) for (const c of [...r.reasons, r.weakSpot]) for (const id of c.sources) add(r.slug, id);
    }
  }
  return out;
}

// Still the same source: the same link, or the same review with a corrected link.
const sameSource = (x, y) => Boolean(x && y) && (x.url === y.url || (x.type === y.type && x.outlet === y.outlet && (x.author || '') === (y.author || '') && Boolean(x.published) && x.published === y.published));

// The ids a page cites that are gone from, or mean another source in, `to`.
export function brokenCitations(page, from, to) {
  const ids = citationsOf(page).get(to.slug) || new Set();
  // A ranking can't list a product that moved to another product type.
  if (page.kind === 'usefit' && to.subcategory !== page.data.type) return [...ids];
  const find = (v, id) => (v?.sources || []).find((s) => s.id === id);
  return [...ids].filter((id) => !sameSource(find(from, id), find(to, id)));
}

// The pages that would break if `to` replaced `from`: [{ kind, slug, sources }].
export function pagesBrokenBy(from, to, pages) {
  if (!from) return []; // a first version has no pages yet
  return pages.map((p) => ({ kind: p.kind, slug: p.slug, sources: brokenCitations(p, from, to) })).filter((p) => p.sources.length);
}

const key = (x) => `${x.kind}:${x.slug}`;

// What the next update can put live. `waiting` is everything approved
// ([{ kind, slug, data }], photos without data), `liveVerdicts` maps a slug to
// the verdict on the site, `livePages` is every page on the site, `onHold`
// maps "kind:slug" to the reason the editor put that item on hold.
// Held back: what is on hold, a verdict that would break a live page with no rewritten version
// waiting, its photo, and the waiting pages that were written from it.
export function planUpdate({ waiting, liveVerdicts, livePages, onHold = new Map() }) {
  const held = new Map(); // key -> { kind, slug, breaks | because | hold }
  for (const w of waiting) if (onHold.has(key(w))) held.set(key(w), { kind: w.kind, slug: w.slug, hold: onHold.get(key(w)) });
  const newVerdicts = waiting.filter((w) => w.kind === 'verdict');
  const waitingPages = waiting.filter((w) => PAGE_KINDS.includes(w.kind));
  for (let changed = true; changed;) {
    changed = false;
    const hold = (item, why) => {
      if (held.has(key(item))) return;
      held.set(key(item), { kind: item.kind, slug: item.slug, ...why });
      changed = true;
    };
    // Pages as they'd be after the update.
    const replaced = new Set(waitingPages.filter((p) => !held.has(key(p))).map(key));
    const stay = livePages.filter((p) => !replaced.has(key(p)));
    for (const v of newVerdicts) {
      if (held.has(key(v))) continue;
      const breaks = pagesBrokenBy(liveVerdicts.get(v.slug), v.data, stay);
      if (breaks.length) hold(v, { breaks });
    }
    for (const v of newVerdicts.filter((x) => held.has(key(x)))) {
      const live = liveVerdicts.get(v.slug);
      for (const p of waitingPages) {
        if (live ? brokenCitations(p, v.data, live).length : citationsOf(p).has(v.slug)) hold(p, { because: v.slug });
      }
      for (const photo of waiting.filter((w) => w.kind === 'photo' && w.slug === v.slug)) hold(photo, { because: v.slug });
    }
  }
  return { go: waiting.filter((w) => !held.has(key(w))), held: [...held.values()] };
}
