// Comparison articles: written from two published verdicts, every citation
// checked in code, and nothing publishes without the editor's approval.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { approveComparison, rejectComparison, verdictBrief, writeComparison } from '../pipeline/compare.js';
import { citedSources, comparisonProblems } from '../src/lib/comparisonSchema.js';
import { memoryStore } from './fakes.js';

const load = (slug) => JSON.parse(readFileSync(new URL(`../src/data/verdicts/${slug}.json`, import.meta.url)));
const sony = load('sony-wh-1000xm5');
const bose = load('bose-quietcomfort-ultra-headphones');
const verdicts = { [sony.slug]: sony, [bose.slug]: bose };
const NOW = new Date('2026-12-16T21:00:00Z');

const ARTICLE = {
  headline: 'Sony WH-1000XM5 vs Bose QuietComfort Ultra',
  summary: 'Both block noise well. Bose blocks a little more.',
  winner: 'b',
  chooseA: [{ text: 'You want easy controls.', sources: ['a:e1'] }],
  chooseB: [{ text: 'You want the most noise blocked.', sources: ['b:e1', 'a:e1'] }],
  rounds: [
    { heading: 'Noise cancelling', winner: 'b', text: 'What Hi-Fi? says Bose blocks more.', sources: ['a:e1'] },
    { heading: 'Comfort', winner: 'tie', text: 'Both are comfortable.', sources: ['a:e2', 'b:e1'] },
  ],
  bottomLine: 'Bose for silence, Sony for simplicity.',
};

function fakeClient(article = ARTICLE) {
  const calls = [];
  return {
    calls,
    beta: {
      messages: {
        stream(params) {
          calls.push(params);
          return { finalMessage: async () => ({ model: params.model, stop_reason: 'end_turn', usage: { input_tokens: 30000, output_tokens: 3000 }, content: [], parsed_output: structuredClone(article) }) };
        },
      },
    },
  };
}

test('compare: the writer sees both verdicts with side-prefixed source ids, and the draft is clean', async () => {
  const client = fakeClient();
  const draft = await writeComparison(sony, bose, { client, now: NOW });
  assert.equal(draft.id, 'sony-wh-1000xm5-vs-bose-quietcomfort-ultra-headphones-202612162100');
  assert.equal(draft.status, 'pending');
  assert.equal(draft.comparison.slug, 'sony-wh-1000xm5-vs-bose-quietcomfort-ultra-headphones');
  assert.deepEqual(draft.problems, []);
  assert.ok(draft.cost.totalUsd > 0 && draft.cost.totalUsd < 0.5, `about $0.20, got ${draft.cost.totalUsd}`);
  const prompt = client.calls[0].messages[0].content;
  assert.match(prompt, /"a:e1/);
  assert.match(prompt, /"b:e1/);
  assert.equal(client.calls[0].tools, undefined, 'no web searches: the verdicts hold the research');
  assert.ok(verdictBrief(sony, 'a').bestFor.every((x) => x.sources.every((s) => s.startsWith('a:'))));
});

test('compare: a made-up citation is caught and blocks publishing', async () => {
  const bad = { ...ARTICLE, rounds: [...ARTICLE.rounds, { heading: 'Battery', winner: 'a', text: 'Sony lasts longer.', sources: ['a:e99'] }] };
  const draft = await writeComparison(sony, bose, { client: fakeClient(bad), now: NOW });
  assert.equal(draft.problems.length, 1);
  assert.match(draft.problems[0], /rounds\[2\] cites "a:e99"/);

  const store = memoryStore();
  store.published.set(sony.slug, sony);
  store.published.set(bose.slug, bose);
  await store.saveComparison(draft);
  await assert.rejects(approveComparison(store, draft.id, { now: NOW }), (err) => err.status === 409 && /a:e99/.test(err.message));
  assert.equal(store.publishedComparisons.size, 0);
});

test('compare: approving publishes the article; a product that is not live blocks it', async () => {
  const store = memoryStore();
  store.published.set(sony.slug, sony);
  const draft = await writeComparison(sony, bose, { client: fakeClient(), now: NOW });
  await store.saveComparison(draft);

  await assert.rejects(approveComparison(store, draft.id), /has no published verdict/);
  store.published.set(bose.slug, bose);
  const approved = await approveComparison(store, draft.id, { now: new Date('2026-12-18T09:00:00Z') });
  assert.equal(approved.status, 'approved');
  const live = store.publishedComparisons.get(draft.comparison.slug);
  assert.equal(live.updated, '2026-12-18');
  assert.deepEqual(comparisonProblems(live, verdicts), []);
  await assert.rejects(approveComparison(store, draft.id), (err) => err.status === 409);
  await assert.rejects(rejectComparison(store, draft.id), (err) => err.status === 409);
});

test('compare: the same product twice, a wrong slug or a broken file are refused', async () => {
  await assert.rejects(writeComparison(sony, sony, { client: fakeClient() }), /two different products/);
  const ok = { slug: 'sony-wh-1000xm5-vs-bose-quietcomfort-ultra-headphones', a: sony.slug, b: bose.slug, ...ARTICLE, published: '2026-12-16', updated: '2026-12-16' };
  assert.deepEqual(comparisonProblems(ok, verdicts), []);
  assert.match(comparisonProblems({ ...ok, slug: 'bose-quietcomfort-ultra-headphones-vs-sony-wh-1000xm5' }, verdicts)[0], /slug should be/);
  assert.match(comparisonProblems({ ...ok, rounds: [] }, verdicts)[0], /rounds/);
  assert.match(comparisonProblems({ ...ok, chooseA: [{ text: 'x', sources: ['e1'] }] }, verdicts)[0], /cites "e1"/);
});

test('compare: sources are numbered once each, in the order the article cites them', () => {
  const c = { a: sony.slug, b: bose.slug, ...ARTICLE };
  const cited = citedSources(c, verdicts);
  assert.deepEqual(cited.map((s) => [s.ref, s.n]), [['a:e1', 1], ['b:e1', 2], ['a:e2', 3]]);
  assert.equal(cited[1].product, bose.productName);
});
