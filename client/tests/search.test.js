// Site search and the product finder: built from published data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { computeVerdict } from '../src/lib/score.js';
import { buildSearchIndex, searchIndex } from '../src/lib/search.js';
import { finderProblems, finderTypes, findProducts, MIN_FINDER_VERDICTS } from '../src/lib/finder.js';
import { pageTypeFromPath } from '../src/lib/analytics.js';

const readDir = (sub) => {
  const dir = new URL(`../src/data/${sub}/`, import.meta.url);
  return readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(new URL(f, dir))));
};
const verdicts = readDir('verdicts').map((v) => ({ ...v, computed: computeVerdict(v) }));
const comparisons = readDir('comparisons');
const problems = readDir('problems');
const mapping = JSON.parse(readFileSync(new URL('../src/data/finder.json', import.meta.url)));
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

test('finder: the mapping points at real "Best for" lines of the right product type', () => {
  assert.deepEqual(finderProblems(mapping, verdicts), []);
  const broken = structuredClone(mapping);
  broken.headphones.uses[0].picks['sony-wh-1000xm5'] = 99;
  broken.headphones.uses[0].picks['jbl-flip-6'] = 0;
  assert.equal(finderProblems(broken, verdicts).length, 2);
});

test('finder: only product types with 3+ verdicts are offered', () => {
  const types = finderTypes(mapping, verdicts);
  assert.ok(types.length > 0);
  assert.ok(types.every((t) => t.count >= MIN_FINDER_VERDICTS));
  const two = verdicts.filter((v) => v.subcategory !== 'speakers' || v.slug !== 'yamaha-hs8');
  assert.ok(!finderTypes(mapping, two).some((t) => t.slug === 'speakers'));
});

test('finder: results match the use, follow the priority, show the matching line, and stop at 3', () => {
  const overall = findProducts(mapping, verdicts, { type: 'headphones', use: 'sound', priority: 'overall' });
  assert.ok(overall.length >= 1 && overall.length <= 3);
  for (let i = 1; i < overall.length; i++) assert.ok(overall[i - 1].v.computed.score >= overall[i].v.computed.score);
  const use = mapping.headphones.uses.find((u) => u.id === 'sound');
  for (const r of overall) assert.equal(r.bestFor, r.v.verdict.bestFor[use.picks[r.v.slug]].text);

  const owners = findProducts(mapping, verdicts, { type: 'headphones', use: 'sound', priority: 'owners' });
  for (let i = 1; i < owners.length; i++) assert.ok(owners[i - 1].v.owners.positiveShare >= owners[i].v.owners.positiveShare);

  const reliable = findProducts(mapping, verdicts, { type: 'air-fryers', use: 'cleanup', priority: 'reliable' });
  for (let i = 1; i < reliable.length; i++) assert.ok((reliable[i - 1].v.owners.reliabilityDeductions ?? 0) <= (reliable[i].v.owners.reliabilityDeductions ?? 0));

  assert.deepEqual(findProducts(mapping, verdicts, { type: 'headphones', use: 'nope' }), []);
  assert.deepEqual(findProducts(mapping, verdicts, { type: 'mice', use: 'sound' }), []);
});

test('click tracking knows the finder and search pages', () => {
  assert.equal(pageTypeFromPath('/finder'), 'finder');
  assert.equal(pageTypeFromPath('/search'), 'search');
});
