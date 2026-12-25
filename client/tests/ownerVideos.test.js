// Owner videos must show the exact model. Everything is faked: no network, no cost.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fakeClaude, fakeFetch, fakeGemini, memoryStore } from './fakes.js';
import { gateFor } from '../pipeline/gate.js';
import { findOwnerVideos, withoutEarlierVideos } from '../pipeline/owners.js';
import { OWNER_VIDEO_RULES, blockedSources } from '../pipeline/ownerVideoRules.js';
import { recheckDraft } from '../pipeline/recheck.js';
import { runPipeline } from '../pipeline/run.js';
import { releaseReason, wrongModelReason } from '../pipeline/videoModel.js';

process.env.YOUTUBE_API_KEY ||= 'test';
process.env.GEMINI_API_KEY ||= 'test';

const VORTEX = 'B096N28SZP';
const reply = (data) => ({ ok: true, status: 200, json: async () => data, text: async () => '' });
// YouTube with these videos: { id, title, description?, published? }
const youtube = (videos, asked = []) => async (url) => {
  const u = new URL(url);
  const kind = u.pathname.split('/').pop();
  if (kind === 'search') return reply({ items: videos.filter((v) => !v.hidden).map((v) => ({ id: { videoId: v.id }, snippet: { title: v.title } })) });
  if (kind === 'commentThreads') asked.push(u.searchParams.get('videoId'));
  if (kind !== 'videos') return reply({ items: [] });
  const ids = u.searchParams.get('id').split(',');
  return reply({ items: videos.filter((v) => ids.includes(v.id)).map((v) => ({ id: v.id, snippet: { title: v.title, description: v.description, channelTitle: 'c', publishedAt: `${v.published || '2026-01-01'}T00:00:00Z` }, statistics: { commentCount: '5' } })) });
};

test('model check: another number, generation or model name is left out', () => {
  const wrong = [
    ['JBL Charge 5', 'JBL Charge 6 review: Four years later', 'An upgrade from the Charge 5?'],
    ['Bose QuietComfort Ultra Headphones', 'Bose QuietComfort Ultra 2 (Problems after 2 Months)', ''],
    ['Bose QuietComfort Ultra Headphones', 'Bose QuietComfort Ultra (Gen 2) Review', ''],
    ['Bose QuietComfort Headphones (2023)', 'Bose FINALLY made the headphones', 'The new QuietComfort Headphones (2nd Gen).'],
    ['Kindle Paperwhite (16GB)', 'Kindle Paperwhite (12th Gen) Review', ''],
    ['Shark Stratos Upright Vacuum (AZ3002)', 'Shark PowerDetect Upright Vacuum REVIEW', ''],
    ['Audio-Technica ATH-M50x', 'Audio-Technica ATH-M50xBT2 6 Month Review', ''],
    ['Instant Vortex Plus 6 qt air fryer', 'Instant Pot Vortex Air Fryer Review', 'The Instant Vortex.'],
  ];
  for (const [name, title, description] of wrong) assert.ok(wrongModelReason(name, { title, description }), title);
});

test('model check: the right model passes, also in comparisons and with time in the title', () => {
  const right = [
    ['JBL Charge 5', 'JBL Charge 5 - After 1 Year Of Playing', ''],
    ['JBL Flip 6', 'JBL Charge 5 vs TWO JBL Flip 6', ''],
    ['Apple AirPods Pro 3', 'AirPods Pro 3 vs Pro 2 One Year Later', ''],
    ['Bose QuietComfort Ultra Headphones', 'Bose QC Ultra Headphones (1st Gen) in 2025', 'Bose QuietComfort Ultra. See also Gen 2.'],
    ['Bose QuietComfort Ultra Headphones', 'Bose QuietComfort Ultra 6 months later', ''],
    ['Breville Bambino Plus (BES500BSS)', 'My 1-year Review Of Breville Bambino Vs Bambino Plus', ''],
    ['Dyson Gen5detect cordless vacuum', 'Which Dyson Should You Buy', 'The V8, the V15 and the Gen 5 Detect.'],
    ['Kindle Paperwhite 12th Gen', 'Kindle Paperwhite Comparison: 12th vs 11th vs 10th Gen', '12th gen'],
    ['Cosori TurboBlaze Air Fryer, 6 qt', '$90 vs $250 Cosori Air Fryer', 'The TurboBlaze and the Iconic.'],
    ['Apple MacBook Air 15-inch M4 (2025)', 'M4 MacBook Air Review - 6 Months Later', ''],
    ['Sony WH-1000XM5', 'Sony WH-1000XM5 - 3 Years Later Review', ''],
  ];
  for (const [name, title, description] of right) assert.equal(wrongModelReason(name, { title, description }), null, title);
});

test('release date: videos from before the model came out are left out, early reviews are not', () => {
  assert.match(releaseReason('2026-11', '2026-07-14'), /before this model came out/);
  assert.equal(releaseReason('2026-11', '2026-10-20'), null);
  assert.equal(releaseReason('2026', '2026-01-05'), null);
  assert.equal(releaseReason(null, '2020-01-01'), null);
  assert.equal(releaseReason('last autumn', '2020-01-01'), null);
  const owners = { videos: [{ id: 'old', published: '2024-01-01' }, { id: 'new', published: '2026-12-01' }], comments: [{ videoId: 'old' }, { videoId: 'new' }], videoNotes: [{ videoId: 'old' }], notes: ['kept'] };
  const r = withoutEarlierVideos(owners, '2026-11-01');
  assert.deepEqual(r.leftOut.map((v) => v.id), ['old']);
  assert.deepEqual([r.owners.videos.length, r.owners.comments.length, r.owners.videoNotes.length, r.owners.notes.length], [1, 1, 0, 1]);
});

test('block list: the three Instant Vortex videos are never used, and checked videos always are', async () => {
  const blocked = OWNER_VIDEO_RULES[VORTEX].block.map((v) => v.id);
  assert.deepEqual(blocked, ['hOcD0RLLljY', 'Zmg7Tcm-yRs', '3_yXc_v8ugs']);
  const title = 'Instant Vortex Plus Air Fryer ClearCook OdorErase one year later';
  const videos = [...blocked, 'other'].map((id) => ({ id, title })).concat(OWNER_VIDEO_RULES[VORTEX].allow.map((v) => ({ id: v.id, title: 'Which air fryer?', hidden: true })));
  const leftOut = [];
  const found = await findOwnerVideos('Instant Vortex Plus 6-quart Air Fryer with ClearCook and OdorErase', { fetchImpl: youtube(videos), asin: VORTEX, leftOut });
  assert.deepEqual(found.map((v) => v.id), ['zns23yaQ9hE', 'q1jYXL0M7Vw', 'other']);
  assert.deepEqual(leftOut.map((v) => v.id), blocked);
  assert.ok(leftOut.every((v) => /blocked by an editor/.test(v.reason)));
  // The list belongs to one product: the same videos are fine for another.
  assert.equal((await findOwnerVideos('Instant Vortex Plus', { fetchImpl: youtube(videos), asin: 'B07VHFMZHJ' })).length, 4);
});

test('block list: the checked Shark, Bose and Ninja videos are never used', async () => {
  const products = [
    ['Shark PowerDetect Cordless', 'B0DDZVKVNJ', ['0uHQZosnnzo', 'M1qhYWs_BsY']],
    ['Bose QuietComfort Ultra Headphones (2nd Gen)', 'B0FDKR293G', ['EcQgJf9Bits', '0owNz-UCnew']],
    ['Ninja Crispi Pro', 'B0FLG6D6Z3', ['VevelZoN6Cg', 'MzQtoZSNtIA']],
  ];
  for (const [name, asin, blocked] of products) {
    const videos = [...blocked, 'other'].map((id) => ({ id, title: `${name} review` }));
    const leftOut = [];
    const found = await findOwnerVideos(name, { fetchImpl: youtube(videos), asin, leftOut });
    assert.deepEqual(found.map((v) => v.id), ['other'], name);
    assert.deepEqual(leftOut.map((v) => v.id), blocked, name);
    assert.ok(leftOut.every((v) => /blocked by an editor/.test(v.reason)), name);
  }
});

test('pipeline: a doubtful video is not read or counted, and the draft says why', async () => {
  const base = fakeFetch({ commentsPerVideo: 24 });
  const read = [];
  const fetchImpl = async (url) => {
    const u = new URL(url);
    if (u.pathname.endsWith('/commentThreads')) read.push(u.searchParams.get('videoId'));
    const res = await base(url);
    if (!u.pathname.endsWith('/videos')) return res;
    const data = await res.json();
    data.items[1].snippet.title = 'Acme Speaker 3 review';
    return reply(data);
  };
  const ids = ['vid1', 'vid2'].flatMap((v) => Array.from({ length: 24 }, (_, i) => `${v}-c${i}`));
  const run = (fetcher) => runPipeline({ name: 'Acme Speaker 2', asin: 'B000TEST01' }, { client: fakeClaude({ ownerOpinionIds: ids }), ai: fakeGemini(), fetchImpl: fetcher, now: new Date('2026-12-16T12:00:00Z') });
  const draft = await run(fetchImpl);
  assert.deepEqual(read, ['vid1']);
  assert.equal(draft.verdict.owners.opinionsCount, 25); // 24 comments and the presenter
  assert.ok(draft.notes.some((n) => /Owner video not used: “Acme Speaker 3 review”.*“speaker 3”/.test(n)));
});

test('gate and re-check: a draft that counts a blocked video can’t be approved, and no money is spent on it', async () => {
  const source = (id, v) => ({ id, type: 'owner', url: `https://www.youtube.com/watch?v=${v}` });
  const verdict = { slug: 'vortex', amazon: { asin: VORTEX }, owners: {}, sources: [source('o1', 'hOcD0RLLljY'), source('o2', 'zns23yaQ9hE')] };
  assert.deepEqual(blockedSources(verdict).map((s) => s.id), ['o1']);
  assert.ok(gateFor(verdict).reasons.some((r) => /Uses 1 blocked owner video \(o1\)/.test(r)));
  assert.deepEqual(blockedSources({ ...verdict, amazon: { asin: 'B000TEST01' } }), []);

  const store = memoryStore();
  await store.saveDraft({ id: 'd1', status: 'pending', recheckRequestedAt: '2026-12-01', verdict });
  const client = fakeClaude();
  const r = await recheckDraft(store, 'd1', { client });
  assert.match(r.stopped, /blocked owner video \(o1\)/);
  assert.equal(r.costUsd, 0);
  assert.equal(client.calls.length, 0);
  const saved = await store.getDraft('d1');
  assert.equal(saved.status, 'stopped');
  assert.equal(saved.recheckRequestedAt, undefined);
});
