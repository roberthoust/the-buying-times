// "Related reading" on verdict pages: built only from published data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { computeVerdict } from '../src/lib/score.js';
import { hasRelated, relatedReading } from '../src/lib/related.js';

const readDir = (sub) => {
  const dir = new URL(`../src/data/${sub}/`, import.meta.url);
  return readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(new URL(f, dir))));
};
const verdicts = readDir('verdicts').map((v) => ({ ...v, computed: computeVerdict(v) }));
const comparisons = readDir('comparisons');
const get = (slug) => verdicts.find((v) => v.slug === slug);
const guides = [{ slug: 'headphones', name: 'Headphones', verdicts: verdicts.filter((v) => v.subcategory === 'headphones') }];

test('related: comparisons with this product, its guide, and the 2 best other verdicts of its type', () => {
  const r = relatedReading(get('sony-wh-1000xm5'), { verdicts, comparisons, guides });
  // Every published comparison that includes the XM5 (more are added over time).
  const expected = comparisons.filter((c) => c.a === 'sony-wh-1000xm5' || c.b === 'sony-wh-1000xm5').map((c) => (c.a === 'sony-wh-1000xm5' ? c.b : c.a)).sort();
  assert.ok(expected.includes('bose-quietcomfort-ultra-headphones'));
  assert.deepEqual(r.comparisons.map((c) => c.other.slug).sort(), expected);
  assert.equal(r.guide.slug, 'headphones');
  assert.equal(r.verdicts.length, 2);
  assert.ok(r.verdicts.every((v) => v.subcategory === 'headphones' && v.slug !== 'sony-wh-1000xm5'));
  assert.ok(r.verdicts[0].computed.score >= r.verdicts[1].computed.score);
  const others = verdicts.filter((v) => v.subcategory === 'headphones' && v.slug !== 'sony-wh-1000xm5');
  assert.equal(r.verdicts[0].computed.score, Math.max(...others.map((v) => v.computed.score)));
});

test('related: a comparison whose other product is unpublished is left out; nothing at all shows nothing', () => {
  const lonely = { slug: 'lonely', subcategory: 'nothing-else', productName: 'Lonely', computed: { score: 7 } };
  const r = relatedReading(lonely, { verdicts: [lonely], comparisons: [{ slug: 'lonely-vs-gone', a: 'lonely', b: 'gone' }], guides });
  assert.deepEqual(r, { problems: null, comparisons: [], guide: null, verdicts: [] });
  assert.equal(hasRelated(r), false);
});
