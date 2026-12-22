// Site search and the product finder: built from published data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { computeVerdict } from '../src/lib/score.js';
import { buildSearchIndex, searchIndex } from '../src/lib/search.js';
import { finderTypes, findProducts, MIN_FINDER_VERDICTS } from '../src/lib/finder.js';
import { pageTypeFromPath } from '../src/lib/analytics.js';

const readDir = (sub) => {
  const dir = new URL(`../src/data/${sub}/`, import.meta.url);
  return readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(new URL(f, dir))));
};
const verdicts = readDir('verdicts').map((v) => ({ ...v, computed: computeVerdict(v) }));
const comparisons = readDir('comparisons');
const problems = readDir('problems');
const mapping = JSON.parse(readFileSync(new URL('../src/data/finder.json', import.meta.url)));
// Real AI rankings (the drafts written on 2026-12-17), kept as fixtures so the tests don't depend on what is approved.
const useFits = ['headphones', 'air-fryers', 'speakers'].map((t) => JSON.parse(readFileSync(new URL(`./fixtures/useFit-${t}.json`, import.meta.url))));
const guides = [{ slug: 'headphones', name: 'Headphones', verdicts: verdicts.filter((v) => v.subcategory === 'headphones') }];
const index = buildSearchIndex({ verdicts, comparisons, guides, problems, categoryName: (v) => (v.category === 'home' ? 'Home' : 'Tech'), subName: (v) => v.subcategory.replace(/-/g, ' ') });

test('search: the index covers verdicts, guides, comparisons and problem pages', () => {
  const types = new Set(index.map((e) => e.type));
  assert.deepEqual([...types].sort(), ['comparison', 'guide', 'problems', 'verdict']);
  assert.equal(index.filter((e) => e.type === 'verdict').length, verdicts.length);
  assert.ok(index.every((e) => e.url.startsWith('/')));
});

test('search: names, model numbers, brands and product types all find things', () => {
  const first = (q) => searchIndex(index, q)[0];
  assert.equal(first('xm5').url, '/reviews/sony-wh-1000xm5');
  assert.equal(first('wh-1000xm6').url, '/reviews/sony-wh-1000xm6');
  assert.equal(first('Sony WH1000XM6').url, '/reviews/sony-wh-1000xm6');
  assert.ok(searchIndex(index, 'bose').every((r) => /Bose/.test(r.title)));
  assert.ok(searchIndex(index, 'air fryer').some((r) => r.url === '/reviews/cosori-turboblaze-air-fryer-6-qt'));
  assert.ok(searchIndex(index, 'flip charge').some((r) => r.type === 'comparison'));
  assert.ok(searchIndex(index, 'airpods problems').some((r) => r.url === '/problems/apple-airpods-pro-3'));
  assert.equal(searchIndex(index, 'headphones')[0].type, 'guide');
  assert.deepEqual(searchIndex(index, 'zzzz'), []);
  assert.deepEqual(searchIndex(index, '   '), []);
});

test('finder: only product types with 3+ verdicts and an approved ranking are offered', () => {
  const types = finderTypes(mapping, useFits, verdicts);
  assert.ok(types.length > 0);
  assert.ok(types.every((t) => t.count >= MIN_FINDER_VERDICTS));
  const two = verdicts.filter((v) => v.subcategory !== 'speakers' || v.slug !== 'yamaha-hs8');
  assert.ok(!finderTypes(mapping, useFits, two).some((t) => t.slug === 'speakers'));
  assert.ok(!finderTypes(mapping, useFits.filter((f) => f.type !== 'headphones'), verdicts).some((t) => t.slug === 'headphones'), 'no ranking, no finder');
  // A use no product fits well is left out (headphones: studio has one pick, so it stays; speakers: yamaha only fits studio).
  assert.ok(types.every((t) => t.uses.length > 0));
});

test('finder: results fit the use best first, then follow the priority, show the first reason, and stop at 3', () => {
  const overall = findProducts(mapping, useFits, verdicts, { type: 'headphones', use: 'sound', priority: 'overall' });
  assert.equal(overall.length, 3);
  for (let i = 1; i < overall.length; i++) {
    const [a, b] = [overall[i - 1], overall[i]];
    assert.ok(a.fit > b.fit || (a.fit === b.fit && a.v.computed.score >= b.v.computed.score));
  }
  assert.equal(overall[0].v.slug, 'sony-wh-1000xm6');
  const rated = useFits.find((f) => f.type === 'headphones').uses.sound;
  for (const r of overall) assert.equal(r.reason, rated.find((x) => x.slug === r.v.slug).reasons[0].text);

  const owners = findProducts(mapping, useFits, verdicts, { type: 'headphones', use: 'sound', priority: 'owners' });
  for (let i = 1; i < owners.length; i++) {
    const [a, b] = [owners[i - 1], owners[i]];
    assert.ok(a.fit > b.fit || a.v.owners.positiveShare >= b.v.owners.positiveShare);
  }
  // A product rated below 3 for the use is never a result.
  const studio = findProducts(mapping, useFits, verdicts, { type: 'headphones', use: 'studio' });
  assert.deepEqual(studio.map((r) => r.v.slug), ['audio-technica-ath-m50x']);

  assert.deepEqual(findProducts(mapping, useFits, verdicts, { type: 'headphones', use: 'nope' }), []);
  assert.deepEqual(findProducts(mapping, useFits, verdicts, { type: 'mice', use: 'sound' }), []);
});

test('click tracking knows the finder and search pages', () => {
  assert.equal(pageTypeFromPath('/finder'), 'finder');
  assert.equal(pageTypeFromPath('/search'), 'search');
});
