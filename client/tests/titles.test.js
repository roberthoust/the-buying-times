// Verdict page titles: "<Product> review: 7.5/10, Consider", from the
// computed score, and short enough for search results. Comparison and Best
// page titles, and the meta descriptions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { MAX_DESCRIPTION_LENGTH, MAX_TITLE_LENGTH, bestTitle, comparisonTitle, metaDescription, verdictTitle } from '../src/lib/site.js';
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

test('comparison titles: ask the question when it fits, then shorten the names, then drop it', () => {
  const p = (productName, brand) => ({ productName, brand });
  assert.equal(comparisonTitle(p('JBL Flip 6', 'JBL'), p('Bose Flex', 'Bose')), 'JBL Flip 6 vs Bose Flex: which should you buy? | Buying Verdict');
  assert.equal(comparisonTitle(p('Sony WH-1000XM6', 'Sony'), p('Sony WH-1000XM5 Wireless', 'Sony')), 'Sony WH-1000XM6 vs WH-1000XM5 Wireless: which should you buy?');
  assert.equal(comparisonTitle(p('Acme One with Extra Long Clause', 'Acme'), p('Other Two', 'Other')), 'Acme One vs Other Two: which should you buy?');
  assert.equal(comparisonTitle(p('Sony WH-1000XM6', 'Sony'), p('Bose QuietComfort Ultra Headphones', 'Bose')), 'Sony WH-1000XM6 vs Bose QuietComfort Ultra Headphones');
  assert.equal(comparisonTitle(p('Bose QuietComfort Ultra Headphones', 'Bose'), p('Bose QuietComfort Headphones (2023)', 'Bose')), 'Bose QuietComfort Ultra vs QuietComfort Headphones (2023)');
});

test('comparison titles: every published comparison fits', () => {
  const read = (sub, f) => JSON.parse(readFileSync(new URL(`../src/data/${sub}/${f}`, import.meta.url)));
  for (const f of readdirSync(new URL('../src/data/comparisons/', import.meta.url)).filter((n) => n.endsWith('.json'))) {
    const c = read('comparisons', f);
    const t = comparisonTitle(read('verdicts', `${c.a}.json`), read('verdicts', `${c.b}.json`));
    assert.ok(t.length <= MAX_TITLE_LENGTH, `${t} (${t.length})`);
    assert.match(t, / vs /);
  }
});

test('Best page titles: year and count from the data, shorter for long names', () => {
  assert.equal(bestTitle({ name: 'Headphones', year: '2026', count: 6 }), 'Best headphones (2026): 6 ranked from expert and owner reviews');
  assert.equal(bestTitle({ name: 'Espresso machines', year: '2026', count: 4 }), 'Best espresso machines (2026): 4 ranked by reviews');
  assert.ok(bestTitle({ name: 'A very long product type name that goes on and on', year: '2026', count: 12 }).length <= MAX_TITLE_LENGTH);
});

test('meta descriptions: whole sentences, or cut between words with an ellipsis', () => {
  assert.equal(metaDescription('Short  text.\n'), 'Short text.');
  const first = 'The 7.5-inch model beats the old one vs. its rivals, and most expert reviewers say so.';
  assert.equal(metaDescription(`${first} ${'More words follow here '.repeat(8)}.`), first);
  const long = `${'word '.repeat(60).trim()}.`;
  const cut = metaDescription(long);
  assert.ok(cut.length <= MAX_DESCRIPTION_LENGTH && cut.endsWith('word…'), cut);
  // An abbreviation doesn't end a sentence, and one very short sentence isn't enough.
  assert.ok(metaDescription(`This is a fairly long opening that compares the first model vs. ${long}`).endsWith('…'));
  assert.ok(metaDescription(`It depends. ${long}`).startsWith('It depends. word'));
  assert.equal(metaDescription(''), '');
});
