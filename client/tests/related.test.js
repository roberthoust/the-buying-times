// "Related reading" on verdict pages: built only from published data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { computeVerdict } from '../src/lib/score.js';
import { MAX_RELATED_COMPARISONS, hasRelated, relatedReading, relatedToComparison, relatedToProblems } from '../src/lib/related.js';

const readDir = (sub) => {
  const dir = new URL(`../src/data/${sub}/`, import.meta.url);
  return readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(new URL(f, dir))));
};
const verdicts = readDir('verdicts').map((v) => ({ ...v, computed: computeVerdict(v) }));
const comparisons = readDir('comparisons');
const problems = readDir('problems');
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

const product = (slug) => ({ slug, productName: slug.toUpperCase() });
const pair = (a, b) => ({ slug: `${a}-vs-${b}`, a, b });
const slugs = (list) => list.map((x) => x.slug);

test('comparison page: both problems pages, then comparisons from each side in turn, at most 4, never itself', () => {
  const data = {
    verdicts: ['a', 'b', 'c', 'd', 'e', 'f'].map(product),
    comparisons: [pair('a', 'b'), pair('a', 'c'), pair('d', 'a'), pair('a', 'e'), pair('a', 'f'), pair('b', 'c'), pair('c', 'd')],
    problems: [{ slug: 'b' }, { slug: 'a' }, { slug: 'c' }],
  };
  const r = relatedToComparison(pair('a', 'b'), data);
  assert.deepEqual(slugs(r.problems), ['a', 'b']);
  assert.deepEqual(slugs(r.comparisons), ['a-vs-c', 'b-vs-c', 'd-vs-a', 'a-vs-e']);
  assert.equal(r.comparisons[2].a.productName, 'D');
});

test('comparison and problems pages: nothing unpublished is linked, and nothing to link gives empty lists', () => {
  const data = { verdicts: [product('a'), product('b')], comparisons: [pair('a', 'b'), pair('a', 'gone'), pair('gone', 'b')], problems: [{ slug: 'gone' }] };
  assert.deepEqual(relatedToComparison(pair('a', 'b'), data), { problems: [], comparisons: [] });
  assert.deepEqual(slugs(relatedToProblems({ slug: 'a' }, data).comparisons), ['a-vs-b']);
  assert.deepEqual(relatedToProblems({ slug: 'z' }, data), { problems: [], comparisons: [] });
});

test('published pages: links are unique, relevant, live and capped', () => {
  const data = { verdicts, comparisons, problems };
  const live = new Set(slugs(comparisons));
  for (const c of comparisons) {
    const r = relatedToComparison(c, data);
    const links = slugs(r.comparisons);
    assert.ok(links.length <= MAX_RELATED_COMPARISONS && new Set(links).size === links.length && !links.includes(c.slug), c.slug);
    assert.ok(r.comparisons.every((x) => live.has(x.slug) && [x.a.slug, x.b.slug].some((s) => s === c.a || s === c.b)), c.slug);
    assert.deepEqual(slugs(r.problems), [c.a, c.b].filter((s) => problems.some((p) => p.slug === s)), c.slug);
  }
  for (const p of problems) {
    const links = relatedToProblems(p, data).comparisons;
    assert.ok(links.length <= MAX_RELATED_COMPARISONS && links.every((x) => live.has(x.slug) && (x.a.slug === p.slug || x.b.slug === p.slug)), p.slug);
  }
});
