// "Common problems" pages: written from one published verdict, every citation
// and number checked in code, gated on evidence, and nothing publishes
// without approval in /admin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { approveProblems, problemsBrief, rejectProblems, writeProblems } from '../pipeline/problems.js';
import { citedProblemSources, problemsArticleProblems, problemsGate } from '../src/lib/problemSchema.js';
import { problemsTitle, MAX_TITLE_LENGTH } from '../src/lib/site.js';
import { recentUrls } from '../pipeline/indexnow.js';
import { memoryStore } from './fakes.js';

const load = (slug) => JSON.parse(readFileSync(new URL(`../src/data/verdicts/${slug}.json`, import.meta.url)));
const xm6 = load('sony-wh-1000xm6');
const NOW = new Date('2026-12-17T03:00:00Z');

const ARTICLE = {
  headline: 'Sony WH-1000XM6 problems: what owners and experts report',
  summary: 'Comfort is the complaint that comes up most. A few owners report cracked headband arms after some months.',
  titleTopics: ['comfort', 'hinge cracks'],
  problems: [
    { heading: 'Shallow ear cups', text: 'Owners describe shallow cups and pressure on the ears.', owners: 'about 14 owners', whoItMatters: 'People with larger ears.', experts: 'mixed', expertNote: null, sources: ['o1', 'o5'] },
    { heading: 'Cracked headband arms', text: 'Some owners report the arms near the hinges cracking within 4 to 7 months.', owners: 'about four owners', whoItMatters: 'Anyone who travels with them.', experts: 'not-covered', expertNote: null, sources: ['o1'] },
    { heading: 'Touch controls', text: 'Touch controls can be unresponsive.', owners: null, whoItMatters: 'People who rely on gestures.', experts: 'no', expertNote: 'Reviewers found the controls fine.', sources: ['o3', 'e1'] },
  ],
  bottomLine: 'Try them on first if comfort worries you.',
};

function fakeClient(article = ARTICLE) {
  const calls = [];
  return {
    calls,
    beta: {
      messages: {
        stream(params) {
          calls.push(params);
          return { finalMessage: async () => ({ model: params.model, stop_reason: 'end_turn', usage: { input_tokens: 12000, output_tokens: 2500 }, content: [], parsed_output: structuredClone(article) }) };
        },
      },
    },
  };
}

test('problems: one call, no web searches, the writer sees only this verdict, and the draft is clean', async () => {
  const client = fakeClient();
  const draft = await writeProblems(xm6, { client, now: NOW });
  assert.equal(client.calls.length, 1);
  assert.equal(client.calls[0].tools, undefined);
  assert.equal(draft.id, 'sony-wh-1000xm6-202612170300');
  assert.equal(draft.kind, 'problems');
  assert.equal(draft.status, 'pending');
  assert.equal(draft.problems.slug, xm6.slug);
  assert.deepEqual(draft.issues, []);
  assert.ok(draft.cost.totalUsd > 0 && draft.cost.totalUsd < 0.3, `about $0.10, got ${draft.cost.totalUsd}`);
  const brief = problemsBrief(xm6);
  assert.equal(brief.ownerOpinions, xm6.owners.opinionsCount);
  assert.match(client.calls[0].messages[0].content, /"o1/);
});

test('problems: made-up citations, owner counts and numbers are caught and block publishing', async () => {
  const bad = structuredClone(ARTICLE);
  bad.problems[0].sources = ['o99'];
  bad.problems[1].owners = 'about 37 owners';
  bad.problems[2].text = 'It fails in 12% of units.';
  const draft = await writeProblems(xm6, { client: fakeClient(bad), now: NOW });
  assert.equal(draft.issues.length, 3, draft.issues.join('\n'));
  assert.match(draft.issues.join('\n'), /cites "o99"/);
  assert.match(draft.issues.join('\n'), /no count of 37 owners/);
  assert.match(draft.issues.join('\n'), /number 12 isn't in the verdict/);

  const store = memoryStore();
  store.published.set(xm6.slug, xm6);
  await store.saveProblems(draft);
  await assert.rejects(approveProblems(store, draft.id, { now: NOW }), (err) => err.status === 409 && /o99/.test(err.message));
  assert.equal(store.publishedProblems.size, 0);
});

test('problems: first-person testing claims are refused, but quoted reviewer words are fine', () => {
  const p = { slug: xm6.slug, ...ARTICLE, published: '2026-12-17', updated: '2026-12-17' };
  assert.deepEqual(problemsArticleProblems(p, xm6), []);
  const tested = { ...p, summary: 'In our testing the cups felt shallow.' };
  assert.match(problemsArticleProblems(tested, xm6).join(), /first-person/);
  const quoted = { ...p, summary: 'One reviewer wrote "I wish the cups were deeper."' };
  assert.deepEqual(problemsArticleProblems(quoted, xm6), []);
});

test('problems: the gate needs 3 expert reviews, 20 owner opinions and 3 problems, before any API call', async () => {
  assert.deepEqual(problemsGate(xm6), []);
  const thin = structuredClone(xm6);
  thin.owners.complaints = thin.owners.complaints.slice(0, 1);
  thin.owners.problemsOverTime = thin.owners.problemsOverTime.slice(0, 1);
  assert.match(problemsGate(thin).join(), /only 2 complaints and problems/);
  const fewOwners = structuredClone(xm6);
  fewOwners.owners.opinionsCount = 5;
  assert.match(problemsGate(fewOwners).join(), /owner opinions/);
  const client = fakeClient();
  await assert.rejects(writeProblems(thin, { client }), (err) => err.status === 400);
  assert.equal(client.calls.length, 0, 'no API call for a verdict that fails the gate');
});

test('problems: approving publishes it; not live blocks it; approve and reject only once', async () => {
  const store = memoryStore();
  const draft = await writeProblems(xm6, { client: fakeClient(), now: NOW });
  await store.saveProblems(draft);
  await assert.rejects(approveProblems(store, draft.id), /has no published verdict/);

  store.published.set(xm6.slug, xm6);
  const approved = await approveProblems(store, draft.id, { now: new Date('2026-12-18T09:00:00Z') });
  assert.equal(approved.status, 'approved');
  const live = store.publishedProblems.get(xm6.slug);
  assert.equal(live.updated, '2026-12-18');
  assert.deepEqual(problemsArticleProblems(live, xm6), []);
  await assert.rejects(approveProblems(store, draft.id), (err) => err.status === 409);
  await assert.rejects(rejectProblems(store, draft.id), (err) => err.status === 409);

  const second = await writeProblems(xm6, { client: fakeClient(), now: new Date('2026-12-19T09:00:00Z') });
  await store.saveProblems(second);
  const rejected = await rejectProblems(store, second.id, { reason: 'Too vague' });
  assert.equal(rejected.status, 'rejected');
  assert.equal(rejected.rejectReason, 'Too vague');
});

test('problems: sources numbered in citation order; title fits; IndexNow sends fresh problem pages', () => {
  const p = { slug: xm6.slug, ...ARTICLE };
  assert.deepEqual(citedProblemSources(p, xm6).map((s) => [s.id, s.n]), [['o1', 1], ['o5', 2], ['o3', 3], ['e1', 4]]);

  assert.equal(problemsTitle({ productName: 'Sony WH-1000XM6', brand: 'Sony', topics: ['comfort', 'hinge'] }), 'Sony WH-1000XM6 problems: comfort, hinge and more');
  assert.equal(problemsTitle({ productName: 'JBL Flip 6', brand: 'JBL', topics: ['battery'] }), 'JBL Flip 6 problems: battery and more | Buying Verdict');
  const long = problemsTitle({ productName: 'Bose QuietComfort Ultra Headphones', brand: 'Bose', topics: ['comfort', 'touch controls'] });
  assert.ok(long.length <= MAX_TITLE_LENGTH, long);

  const urls = recentUrls([], { now: NOW, problems: [{ slug: xm6.slug, updated: '2026-12-17' }, { slug: 'old', updated: '2026-01-01' }] });
  assert.deepEqual(urls, ['https://buyingverdict.com/problems/sony-wh-1000xm6']);
});
