import { test } from 'node:test';
import { findRecalls, recallMatch } from '../pipeline/recalls.js';
import assert from 'node:assert/strict';
import { mkdtemp, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { runPipeline } from '../pipeline/run.js';
import { onlyPublisher, publisherOf } from '../src/lib/publishers.js';
import { withPageNotes } from '../pipeline/steps/scorecheck.js';
import { openCheckpoint } from '../pipeline/checkpoint.js';
import { gradeComments } from '../pipeline/evalComments.js';
import { fakeClaude, fakeFetch, fakeGemini } from './fakes.js';

process.env.YOUTUBE_API_KEY = 'test';
process.env.GEMINI_API_KEY = 'test';

const ownerIds = [...Array.from({ length: 12 }, (_, i) => `vid1-c${i}`), ...Array.from({ length: 10 }, (_, i) => `vid2-c${i}`)];
const product = { name: 'Acme Speaker 2', asin: 'B000TEST01' };

test('page notes: numbers and quotes must be on the page', () => {
  const html = `<html><body><p>${'Filler words about sound. '.repeat(120)}</p><p>In our test the battery lasted 14 hours 37 minutes. It costs $1,299. “Loud, tough and easy to like.”</p></body></html>`;
  const review = { pros: ['old note'], cons: [], findings: ['old 99 hours'], quote: null };
  const page = { pageLoaded: true, pros: ['loud'], cons: ['heavy'], findings: ['14 hours 37 minutes in its test', 'lasted 20 hours', 'costs 1299 dollars'], quote: 'Loud, tough and easy to like' };
  const r = withPageNotes(review, page, html);
  assert.deepEqual(r.review.findings, ['14 hours 37 minutes in its test', 'costs 1299 dollars']);
  assert.equal(r.review.quote, 'Loud, tough and easy to like');
  assert.deepEqual(r.dropped, ['lasted 20 hours']);
  assert.equal(withPageNotes(review, { ...page, quote: 'Best speaker ever made' }, html).review.quote, null);
  // A page whose text can't be read by code keeps what the model read.
  assert.equal(withPageNotes(review, page, '<html></html>').review.findings.length, 3);
  // A page that wouldn't load keeps the research notes.
  assert.deepEqual(withPageNotes(review, { pageLoaded: false }, html).review, review);
});

test('publishers: sites with the same owner count as one', () => {
  const r = (...urls) => urls.map((url) => ({ url }));
  assert.equal(publisherOf('https://www.techradar.com/x'), publisherOf('https://www.tomsguide.com/y'));
  assert.equal(onlyPublisher(r('https://www.techradar.com/x', 'https://www.tomsguide.com/y')), 'Future plc');
  assert.equal(onlyPublisher(r('https://www.techradar.com/x', 'https://www.soundguys.com/y')), null);
});

test('a crashed run resumes: finished steps are not paid for twice, and the failure says what it spent', async () => {
  process.env.RUN_CACHE_DIR = await mkdtemp(path.join(tmpdir(), 'runs-'));
  try {
    const options = { ai: fakeGemini(), fetchImpl: fakeFetch() };
    const broken = fakeClaude({ ownerOpinionIds: ownerIds });
    const stream = broken.beta.messages.stream;
    broken.beta.messages.stream = (p) => {
      if (p.system.startsWith('You write verdict pages')) throw new Error('connection lost');
      return stream(p);
    };
    await assert.rejects(runPipeline(product, { client: broken, ...options }), (err) => /connection lost/.test(err.message) && err.cost.totalUsd > 0);
    const client = fakeClaude({ ownerOpinionIds: ownerIds });
    const draft = await runPipeline(product, { client, ...options });
    assert.equal(draft.gate.ready, true, draft.gate.reasons.join(' '));
    assert.ok(!client.calls.some((c) => /^(You research products|You analyze reviews|You classify)/.test(c.system)));
    assert.deepEqual(await readdir(process.env.RUN_CACHE_DIR), []); // removed once the draft is made
  } finally {
    delete process.env.RUN_CACHE_DIR;
  }
});

test('checkpoint: without a folder every step runs', async () => {
  const saved = await openCheckpoint(product, { dir: '' });
  let n = 0;
  await saved.step('a', () => { n += 1; });
  await saved.step('a', () => { n += 1; });
  assert.equal(n, 2);
});

test('comment grading: owners found, sentiment and failures', () => {
  const labels = [
    { id: 'a', owner: true, sentiment: 'positive', problem: 'none' },
    { id: 'b', owner: true, sentiment: 'mixed', problem: 'broke' },
    { id: 'c', owner: false },
    { id: 'd', owner: true, sentiment: 'negative', problem: 'none' },
    { id: 'deleted', owner: true, sentiment: 'negative', problem: 'none' },
  ];
  const got = (id, isOwnerOpinion, sentiment = 'mixed', problem = 'none') => ({ id, isOwnerOpinion, sentiment, problem });
  const g = gradeComments(labels, [got('a', true, 'positive'), got('b', true, 'negative', 'none'), got('c', true, 'positive'), got('d', false)]);
  assert.deepEqual([g.graded, g.precision, g.recall, g.sentiment, g.problem, g.brokeMissed], [4, 67, 67, 50, 50, 1]);
});

test('recalls: only the exact model counts; near names are left for a person', () => {
  const m = (title, name, brand, extra = {}) => recallMatch({ Title: title, ...extra }, { name, brand });
  assert.equal(m('Acme Recalls Vortex Plus Air Fryers Due to Burn Hazard', 'Acme Vortex Plus Air Fryer (6 qt)', 'Acme'), 'sure');
  assert.equal(m('Acme Recalls Vortex Plus Air Fryers', 'Acme Vortex Air Fryer', 'Acme'), 'possible');
  assert.equal(m('Apple Recalls MacBook Pro Laptops', 'Apple MacBook Air', 'Apple'), 'possible');
  assert.equal(m('JBL Recalls Charge 6 Speakers', 'JBL Charge 5', 'JBL'), null);
  assert.equal(m('Other Recalls Vortex Plus', 'Acme Vortex Plus', 'Acme'), null);
  assert.equal(m('Acme Recalls Speakers', 'Acme Speaker', 'Acme'), null);
  assert.equal(m('Acme Recalls Fryers', 'Acme Vortex Plus', 'Acme', { Products: [{ Name: 'Fryer', Model: 'Vortex Plus' }] }), 'sure');
  assert.equal(m('Shark Recalls Vacuums', 'Shark Stratos Upright Vacuum (AZ3002)', 'Shark', { Products: [{ Name: 'Vacuum', Model: 'AZ3002' }] }), 'sure');
  // Names without the brand, with features, or with a chip or size.
  assert.equal(m('Audio-Technica Recalls ATH-M50x Headphones', 'ATH-M50x', 'Audio-Technica'), 'sure');
  assert.equal(m('Audio-Technica Recalls ATH-CK3TW Charging Cases', 'ATH-M50x', 'Audio-Technica'), null);
  assert.ok(m('Instant Recalls Vortex Plus Air Fryers', 'Instant Vortex Plus 6-quart Air Fryer with ClearCook and OdorErase', 'Instant'));
  assert.equal(m('Apple Recalls MacBook Air Laptops', 'Apple MacBook Air 15-inch M4 (2025)', 'Apple'), 'possible');
});

test('recalls: a failed lookup is reported, never read as "no recall"', async () => {
  const down = await findRecalls({ name: 'Acme Vortex', brand: 'Acme' }, { fetchImpl: async () => ({ ok: false, status: 503 }) });
  assert.match(down.error, /503/);
  const vague = await findRecalls({ name: 'Acme Wireless Speaker', brand: 'Acme' }, { fetchImpl: async () => { throw new Error('not called'); } });
  assert.match(vague.error, /no model name/);
});

test('a recall goes on the page, and the fact-check reads the review pages themselves', async () => {
  const ownerIds = ['vid1', 'vid2'].flatMap((v) => Array.from({ length: 11 }, (_, i) => `${v}-c${i}`));
  const client = fakeClaude({ ownerOpinionIds: ownerIds });
  const url = 'https://reviews-a.test/acme';
  const pages = { [url]: `<html><body><article><p>PAGE-MARKER ${'The Acme Speaker 2 is loud, with 18 hours battery. '.repeat(80)}</p></article></body></html>` };
  const recalls = [{ RecallID: 1, Title: 'Acme Recalls Acme Speaker 2 Due to Fire Hazard', RecallDate: '2026-03-01T00:00:00', URL: 'https://www.cpsc.gov/Recalls/1', Products: [] }];
  const draft = await runPipeline({ name: 'Acme Speaker 2', asin: 'B000TEST01' }, { client, ai: fakeGemini(), fetchImpl: fakeFetch({ pages, recalls }), now: new Date('2026-12-16T12:00:00Z') });
  assert.deepEqual(draft.verdict.recall, { title: 'Acme Recalls Acme Speaker 2 Due to Fire Hazard', date: '2026-03-01', url: 'https://www.cpsc.gov/Recalls/1' });
  assert.deepEqual(draft.problems, []);
  const check = client.calls.find((c) => c.system.startsWith('You fact-check'));
  assert.ok(JSON.stringify(check.messages).includes('PAGE-MARKER'));
  assert.ok(draft.notes.some((n) => n.includes('full text of 1 of 3')));
  assert.ok(!JSON.stringify(draft).includes('PAGE-MARKER'), 'page text is never saved');
});
