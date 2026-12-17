// Verdict page titles: "<Product> review: 7.5/10, Consider", from the
// computed score, and short enough for search results.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { MAX_TITLE_LENGTH, verdictTitle } from '../src/lib/site.js';
import { computeVerdict } from '../src/lib/score.js';

test('titles: score and label, site name only when it fits', () => {
  assert.equal(verdictTitle({ productName: 'JBL Flip 6', brand: 'JBL', score: 7.66, label: 'Consider' }), 'JBL Flip 6 review: 7.7/10, Consider | Buying Verdict');
  assert.equal(verdictTitle({ productName: 'Bose QuietComfort Ultra Headphones', brand: 'Bose', score: 6.8, label: 'Consider' }), 'Bose QuietComfort Ultra Headphones review: 6.8/10, Consider');
});

test('titles: brand added when the name lacks it; no score says "the verdict"', () => {
  assert.equal(verdictTitle({ productName: 'ATH-M50x', brand: 'Audio-Technica', score: 6.6, label: 'Consider' }), 'Audio-Technica ATH-M50x review: 6.6/10, Consider | Buying Verdict');
  assert.equal(verdictTitle({ productName: 'JBL Flip 6', brand: 'JBL', score: null, label: null }), 'JBL Flip 6 review: the verdict | Buying Verdict');
});

test('titles: too long drops the label first, then a "with ..." clause', () => {
  assert.equal(verdictTitle({ productName: 'Ninja Crispi 4-in-1 Glass Air Fryer (FN101)', brand: 'Ninja', score: 7.8, label: 'Consider' }), 'Ninja Crispi 4-in-1 Glass Air Fryer (FN101) review: 7.8/10');
  assert.equal(
    verdictTitle({ productName: 'Instant Vortex Plus 6-quart Air Fryer with ClearCook and OdorErase', brand: 'Instant', score: 7.7, label: 'Consider' }),
    'Instant Vortex Plus 6-quart Air Fryer review: 7.7/10, Consider',
  );
});

test('titles: every published verdict fits', () => {
  const dir = new URL('../src/data/verdicts/', import.meta.url);
  for (const f of readdirSync(dir)) {
    const v = JSON.parse(readFileSync(new URL(f, dir)));
    const c = computeVerdict(v);
    const t = verdictTitle({ productName: v.productName, brand: v.brand, score: c.score, label: c.label });
    assert.ok(t.length <= MAX_TITLE_LENGTH, `${t} (${t.length})`);
    if (c.score !== null) assert.ok(t.includes(`${c.score.toFixed(1)}/10`), t);
  }
});
