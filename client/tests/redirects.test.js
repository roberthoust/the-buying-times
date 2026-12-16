// Old review addresses (src/data/redirects.json) and the 301s in vercel.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { CATEGORIES } from '../src/lib/site.js';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const redirects = read('../src/data/redirects.json');
const vercel = read('../vercel.json');
const live = (slug) => existsSync(new URL(`../src/data/verdicts/${slug}.json`, import.meta.url));
const legacy = (slug) => existsSync(new URL(`../src/data/legacy/reviews/${slug}.json`, import.meta.url));
const permanent = Object.fromEntries((vercel.redirects || []).filter((r) => r.permanent).map((r) => [r.source, r.destination]));

test('redirects: retired products send their old address to a real category page', () => {
  for (const [slug, to] of Object.entries(redirects.retired)) {
    assert.ok(legacy(slug), `${slug} is not an old review`);
    const [, , cat, sub] = to.split('/');
    assert.ok(to.startsWith('/category/') && CATEGORIES[cat] && (!sub || CATEGORIES[cat].subcategories[sub]), `${to} is not a category page`);
    assert.equal(permanent[`/reviews/${slug}`], to, `vercel.json needs a 301 for /reviews/${slug}`);
  }
});

test('redirects: a replaced product gets its 301 once, and only once, the new verdict is live', () => {
  for (const [slug, next] of Object.entries(redirects.replacedBy)) {
    assert.ok(legacy(slug), `${slug} is not an old review`);
    assert.ok(!live(slug), `${slug} has its own verdict; it is not replaced`);
    const has = permanent[`/reviews/${slug}`];
    if (live(next)) assert.equal(has, `/reviews/${next}`, `${next} is live: add a 301 from /reviews/${slug} to /reviews/${next} in vercel.json`);
    else assert.equal(has, undefined, `${next} is not live yet, so /reviews/${slug} must not redirect to it`);
  }
  // Every 301 into /reviews/ lands on a live verdict.
  for (const [from, to] of Object.entries(permanent)) {
    if (to.startsWith('/reviews/')) assert.ok(live(to.slice('/reviews/'.length)), `${from} redirects to ${to}, which is not live`);
  }
});
