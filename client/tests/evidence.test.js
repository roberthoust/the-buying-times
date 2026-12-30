import { test } from 'node:test';
import { byVideo, confirmFailures } from '../pipeline/steps/analysis.js';
import { fairOrder, fetchComments, findOwnerVideos, sampleOwners, searchName } from '../pipeline/owners.js';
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

const many = (videoId, n, extra = () => ({})) => Array.from({ length: n }, (_, i) => ({ id: `${videoId}-${i}`, videoId, text: 'x', ...extra(i) }));

test('comments: the order is random but always the same, and videos take turns', () => {
  const all = [...many('a', 50), ...many('b', 50)];
  const order = fairOrder(all).map((c) => c.id);
  assert.equal(new Set(order).size, 100);
  const a = many('a', 50);
  assert.deepEqual(fairOrder([...a].reverse()), fairOrder(a));
  assert.notDeepEqual(fairOrder(a), a);
  assert.equal(order.slice(0, 10).filter((id) => id.startsWith('a')).length, 5);
});

test('owners: reading stops when there are enough, one video is capped and a person counts once', async () => {
  let read = 0;
  const everyoneOwns = async (batch) => {
    read += batch.length;
    return batch.map((c) => ({ id: c.id, isOwnerOpinion: true, sentiment: 'positive', problem: 'none' }));
  };
  const count = (classes) => classes.filter((c) => c.isOwnerOpinion).length;
  assert.ok(count(await sampleOwners(['a', 'b', 'c', 'd', 'e', 'f'].flatMap((v) => many(v, 500)), everyoneOwns)) >= 200);
  assert.ok(read <= 600);
  assert.equal(count(await sampleOwners(many('a', 500), everyoneOwns)), 50);
  assert.equal(count(await sampleOwners(many('a', 40, () => ({ author: 'same' })), everyoneOwns)), 1);
  read = 0;
  const nobody = async (batch) => {
    read += batch.length;
    return batch.map((c) => ({ id: c.id, isOwnerOpinion: false }));
  };
  await sampleOwners(['a', 'b', 'c'].flatMap((v) => many(v, 1000)), nobody);
  assert.equal(read, 2400);
});

test('comments: every page is read, and the channel itself is left out', async () => {
  process.env.YOUTUBE_API_KEY ||= 'test';
  const comment = (n) => ({ id: `c${n}`, snippet: { channelId: 'u0', topLevelComment: { snippet: { textDisplay: 'hi', authorChannelId: { value: `u${n}` } } } } });
  const page = (from, next) => ({ nextPageToken: next, items: Array.from({ length: 100 }, (_, i) => comment(from + i)) });
  const fetchImpl = async (url) => {
    const data = new URL(url).searchParams.get('pageToken') ? page(100) : page(0, 'p2');
    return { ok: true, status: 200, json: async () => data, text: async () => '' };
  };
  const got = await fetchComments({ id: 'v', comments: 1 }, { fetchImpl });
  assert.equal(got.length, 199);
  assert.ok(!JSON.stringify(got).includes('"u5"'), 'channel ids are not kept');
});

test('failures: a second read can lower a failure claim, never add or raise one', async () => {
  const comments = ['a', 'b', 'c', 'd'].map((id) => ({ id, text: id }));
  const classes = [
    { id: 'a', isOwnerOpinion: true, sentiment: 'negative', problem: 'broke' },
    { id: 'b', isOwnerOpinion: true, sentiment: 'negative', problem: 'broke' },
    { id: 'c', isOwnerOpinion: true, sentiment: 'mixed', problem: 'wore' },
    { id: 'd', isOwnerOpinion: true, sentiment: 'positive', problem: 'none' },
  ];
  const client = fakeClaude({ failureChecks: { b: 'none' } });
  const out = await confirmFailures(classes, comments, 'Acme Speaker 2', { client });
  assert.deepEqual(out.map((c) => c.problem), ['broke', 'none', 'wore', 'none']);
  assert.ok(!client.calls[0].messages[0].content.includes('id="d"'), 'only failures are read again');
});

test('videos: small long-term videos do not crowd out the ones where owners talk', async () => {
  process.env.YOUTUBE_API_KEY ||= 'test';
  const videos = [
    ...Array.from({ length: 9 }, (_, i) => ({ id: `long${i}`, title: `Acme Speaker 2 ${i + 2} months later`, comments: 3 })),
    ...Array.from({ length: 7 }, (_, i) => ({ id: `big${i}`, title: 'Acme Speaker 2 review', comments: 500 + i })),
  ];
  const queries = [];
  const fetchImpl = async (url) => {
    const u = new URL(url);
    const q = u.searchParams.get('q');
    if (q) queries.push(q);
    const items = q
      ? videos.filter((v) => (/^acme speaker 2 review$/i.test(q) ? v.id.startsWith('big') : v.id.startsWith('long'))).map((v) => ({ id: { videoId: v.id }, snippet: { title: v.title } }))
      : videos.filter((v) => u.searchParams.get('id').split(',').includes(v.id)).map((v) => ({ id: v.id, snippet: { title: v.title, channelTitle: 'x', publishedAt: '2026-01-01T00:00:00Z' }, statistics: { commentCount: String(v.comments) } }));
    return { ok: true, status: 200, json: async () => ({ items }), text: async () => '' };
  };
  const found = await findOwnerVideos('Acme Speaker 2', { fetchImpl });
  assert.equal(found.length, 8);
  assert.equal(found.filter((v) => v.id.startsWith('long')).length, 3);
  assert.equal(queries.length, 2, 'stops once there are enough comments to read');
});

test('video search: a model number stays in the search, a size does not', () => {
  assert.equal(searchName('JBL Charge 5'), 'jbl charge 5');
  assert.equal(searchName('Apple AirPods Pro 3'), 'apple airpods pro 3');
  assert.ok(!/\b6\b/.test(searchName('Cosori TurboBlaze Air Fryer, 6 qt')));
  assert.equal(searchName('Dyson Gen5detect'), 'dyson gen5detect');
});

test('corrections: a warning with a fix is corrected when the second check agrees, and never removed', async () => {
  const { fixCandidates, removeUnconfirmed } = await import('../pipeline/autofix.js');
  const verdict = {
    sources: [{ id: 'e1', type: 'expert' }],
    verdict: { summary: 'Old.', bestFor: [{ text: 'Parties', sources: ['e1'] }], skipIf: [] },
  };
  const warn = { severity: 'warning', where: 'verdict.bestFor[0]', claim: 'Parties', problem: 'Overstated.', fix: { text: 'Small parties', sources: ['e1'] } };
  const err = { ...warn, severity: 'error', fix: { text: 'Quiet rooms', sources: ['e1'] } };
  assert.equal(fixCandidates(verdict, [warn])[0].after, 'Small parties');
  assert.equal(fixCandidates(verdict, [warn, err])[0].after, 'Quiet rooms', 'an error goes first');
  assert.equal(fixCandidates(verdict, [{ ...warn, claim: 'Expert score for X' }]).length, 0);
  assert.equal(removeUnconfirmed(verdict, [warn]).removed, 0);
});

test('research: too few reviews means one more search, and a live page’s reviews are read again', async () => {
  const ownerIds = ['vid1', 'vid2'].flatMap((v) => Array.from({ length: 11 }, (_, i) => `${v}-c${i}`));
  const client = fakeClaude({ ownerOpinionIds: ownerIds });
  await runPipeline({ name: 'Acme Speaker 2', slug: 'dyson-gen5detect' }, { client, ai: fakeGemini(), fetchImpl: fakeFetch() }).catch(() => {});
  const searches = client.calls.filter((c) => c.system.startsWith('You research products'));
  assert.equal(searches.length, 2);
  const [first, second] = searches.map((c) => JSON.stringify(c.messages));
  assert.match(first, /already cites these reviews[^]*https:/);
  assert.match(second, /reviews-a\.test/);
  assert.ok(searches[1].tools[0].blocked_domains.includes('reviews-a.test'));
});

test('comments: one that is downloaded twice counts once', async () => {
  const twice = [...many('a', 5), ...many('a', 5)];
  const out = await sampleOwners(twice, async (batch) => batch.map((c) => ({ id: c.id, isOwnerOpinion: true })));
  assert.equal(out.length, 5);
});

test('the comment sorter is told which video each comment was posted on', () => {
  const text = byVideo([
    { id: 'a', videoId: 'v1', videoTitle: 'Acme <Vac> 9 review', text: 'love mine' },
    { id: 'b', videoId: 'v2', videoTitle: 'Acme Vac 8 review', text: 'broke' },
    { id: 'c', videoId: 'v1', videoTitle: 'Acme <Vac> 9 review', text: 'mine too' },
  ]);
  assert.equal(text.match(/<video>/g).length, 2);
  assert.match(text, /<title>Acme ‹Vac> 9 review<\/title>\n<comment id="a">love mine<\/comment>\n<comment id="c">/);
  assert.match(text, /<title>Acme Vac 8 review<\/title>\n<comment id="b">/);
});
