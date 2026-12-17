// "Best X for a use" pages: only for uses with 3+ published verdicts,
// ranked by score, every line taken from the verdict itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { computeVerdict } from '../src/lib/score.js';
import { MIN_USE_PICKS, bestUsePages, bestUseCandidates } from '../src/lib/bestUse.js';
import { recentUrls } from '../pipeline/indexnow.js';
import { pageTypeFromPath } from '../src/lib/analytics.js';

const dir = new URL('../src/data/verdicts/', import.meta.url);
const verdicts = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(new URL(f, dir)))).map((v) => ({ ...v, computed: computeVerdict(v) }));
const mapping = JSON.parse(readFileSync(new URL('../src/data/finder.json', import.meta.url)));

test('best for a use: a page only when 3 or more published verdicts fit', () => {
  const all = bestUseCandidates(mapping, verdicts);
  const pages = bestUsePages(mapping, verdicts);
  assert.ok(pages.length > 0);
  assert.ok(pages.every((p) => p.picks.length >= MIN_USE_PICKS));
  assert.ok(all.filter((c) => !c.live).every((c) => c.picks.length < MIN_USE_PICKS));
  assert.ok(pages.some((p) => p.slug === 'headphones-for-travel'));

  // Unpublish one of the three travel picks and the page goes away.
  const fewer = verdicts.filter((v) => v.slug !== 'sony-wh-1000xm5');
  assert.ok(!bestUsePages(mapping, fewer).some((p) => p.slug === 'headphones-for-travel'));
});

test('best for a use: picks ranked by score, each with its own "Best for" line and sources', () => {
  for (const p of bestUsePages(mapping, verdicts)) {
    const use = mapping[p.type].uses.find((u) => u.id === p.useId);
    for (let i = 1; i < p.picks.length; i++) assert.ok(p.picks[i - 1].v.computed.score >= p.picks[i].v.computed.score, p.slug);
    for (const { v, bestFor } of p.picks) {
      assert.equal(v.subcategory, p.type);
      assert.equal(bestFor, v.verdict.bestFor[use.picks[v.slug]]);
      assert.ok(bestFor.sources.length > 0 && bestFor.sources.every((id) => v.sources.some((s) => s.id === id)));
    }
  }
});

test('best for a use: slugs are unique and tracked as their own page type; IndexNow sends them when a pick is fresh', () => {
  const slugs = bestUseCandidates(mapping, verdicts).map((c) => c.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  assert.equal(pageTypeFromPath('/best/headphones-for-travel'), 'best_use');
  assert.equal(pageTypeFromPath('/best/headphones'), 'best_guide');

  const pages = bestUsePages(mapping, verdicts);
  const now = new Date('2026-12-17T12:00:00Z');
  const fresh = pages.map((p) => ({ ...p, picks: p.picks.map((x, i) => ({ v: { ...x.v, updated: i === 0 && p.slug === 'headphones-for-travel' ? '2026-12-17' : '2025-01-01' } })) }));
  assert.deepEqual(recentUrls([], { now, usePages: fresh }), ['https://buyingverdict.com/best/headphones-for-travel']);
});
