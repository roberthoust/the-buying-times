// "Best X for a use" pages and the AI use ranking behind them: ranked by how
// well each product fits the use (then overall score), only for uses with 3+
// picks, every reason citing its own verdict's sources, and a draft the
// editor approves as a whole.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { computeVerdict } from '../src/lib/score.js';
import { MIN_USE_PICKS, bestUsePages, bestUseCandidates, groupByType, numberUseSources, ranksForProduct, shownUses } from '../src/lib/bestUse.js';
import { MIN_PICK_FIT, staleUseFit, rankingProblems } from '../src/lib/useFitSchema.js';
import { approveUseFit, estimateUsd, rankingPrompt, rejectUseFit, writeUseFit } from '../pipeline/bestUses.js';
import { recentUrls } from '../pipeline/indexnow.js';
import { pageTypeFromPath } from '../src/lib/analytics.js';
import { memoryStore } from './fakes.js';

// The verdicts these rankings were written from, kept as fixtures so publishing
// a new verdict or ranking can't break the tests.
const verdicts = JSON.parse(readFileSync(new URL('./fixtures/verdicts.json', import.meta.url))).map((v) => ({ ...v, computed: computeVerdict(v) }));
const mapping = JSON.parse(readFileSync(new URL('../src/data/finder.json', import.meta.url)));
const fixture = (t) => JSON.parse(readFileSync(new URL(`./fixtures/useFit-${t}.json`, import.meta.url)));
const useFits = ['headphones', 'air-fryers', 'speakers'].map(fixture);
const usesOf = (type) => mapping[type].uses.map((u) => u.id);

test('use ranking: the real rankings pass every check (citations, numbers, every product and use rated)', () => {
  for (const f of useFits) assert.deepEqual(rankingProblems(f, { uses: usesOf(f.type), verdicts }), [], f.type);
});

test('use ranking: made-up citations, numbers, first person, missing ratings and other types are refused', () => {
  const bad = structuredClone(fixture('headphones'));
  bad.uses.travel[0].reasons[0].sources = ['e99'];
  bad.uses.travel[1].weakSpot.text = 'Battery lasts 412 hours.';
  bad.uses.noise[0].reasons[0].text = 'We tested it on a plane.';
  bad.uses.comfort.pop();
  bad.uses.sound.push({ ...bad.uses.sound[0], slug: 'jbl-flip-6' });
  delete bad.uses.budget;
  const problems = rankingProblems(bad, { uses: usesOf('headphones'), verdicts }).join('\n');
  assert.match(problems, /cites "e99", which isn't a source of its verdict/);
  assert.match(problems, /the number 412 isn't in its verdict/);
  assert.match(problems, /first-person or testing claim/);
  assert.match(problems, /comfort: .* isn't rated/);
  assert.match(problems, /jbl-flip-6: not one of the verdicts it was written from/);
  assert.match(problems, /no ranking for the use "budget"/);
  const outOfRange = structuredClone(fixture('headphones'));
  outOfRange.uses.travel[0].fit = 6;
  assert.ok(rankingProblems(outOfRange, { uses: usesOf('headphones'), verdicts }).length > 0);
});

test('best for a use: ranked by fit for the use, then overall score, not by overall score alone', () => {
  const pages = bestUsePages(mapping, useFits, verdicts);
  assert.ok(pages.length > 0);
  for (const p of pages) {
    assert.ok(p.picks.length >= MIN_USE_PICKS && p.picks.every((x) => x.fit >= MIN_PICK_FIT));
    assert.ok(p.notFor.every((x) => x.fit < MIN_PICK_FIT));
    for (let i = 1; i < p.picks.length; i++) {
      const [a, b] = [p.picks[i - 1], p.picks[i]];
      assert.ok(a.fit > b.fit || (a.fit === b.fit && a.v.computed.score >= b.v.computed.score), p.slug);
    }
    assert.equal(p.reviewed, verdicts.filter((v) => v.subcategory === p.type).length);
  }
  // The use decides: the ATH-M50x is the only studio pick (no page: 1 pick),
  // and the lower-scored Anker leads "spending less" without a page either.
  const all = bestUseCandidates(mapping, useFits, verdicts);
  const studio = all.find((c) => c.slug === 'headphones-for-studio');
  assert.deepEqual(studio.picks.map((x) => x.v.slug), ['audio-technica-ath-m50x']);
  assert.equal(studio.live, false);
  const calls = all.find((c) => c.slug === 'headphones-for-calls');
  assert.equal(calls.picks[0].v.slug, 'sony-wh-1000xm5');
  assert.ok(all.filter((c) => !c.shown).every((c) => c.picks.length < MIN_USE_PICKS && !c.live));
  // No ranking for a type: no pages for it.
  assert.ok(!bestUsePages(mapping, useFits.filter((f) => f.type !== 'headphones'), verdicts).some((p) => p.type === 'headphones'));
});

test('best for a use: slugs are unique, tracked as their own page type, and sent to IndexNow when a pick or the ranking is fresh', () => {
  const slugs = bestUseCandidates(mapping, useFits, verdicts).map((c) => c.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  assert.equal(pageTypeFromPath('/best/headphones-for-travel'), 'best_use');
  assert.equal(pageTypeFromPath('/best/headphones'), 'best_guide');

  const pages = bestUsePages(mapping, useFits, verdicts);
  const now = new Date('2026-12-17T12:00:00Z');
  const stale = (p) => ({ ...p, rankedOn: '2025-01-01', picks: p.picks.map((x) => ({ v: { ...x.v, updated: '2025-01-01' } })) });
  const fresh = pages.map((p) => (p.slug === 'headphones-for-travel' ? { ...stale(p), rankedOn: '2026-12-17' } : stale(p)));
  assert.deepEqual(recentUrls([], { now, usePages: fresh }), ['https://buyingverdict.com/best/headphones-for-travel']);
});

test('use ranking: one call per type, saved as a draft, approved or rejected as a whole; the budget estimate is in range', async () => {
  const type = 'headphones';
  const list = verdicts.filter((v) => v.subcategory === type);
  const answer = { uses: Object.entries(fixture(type).uses).map(([use, ratings]) => ({ use, ratings })) };
  const calls = [];
  const client = { beta: { messages: { stream(params) {
    calls.push(params);
    return { finalMessage: async () => ({ model: params.model, stop_reason: 'end_turn', usage: { input_tokens: 25000, output_tokens: 17000 }, content: [], parsed_output: answer }) };
  } } } };
  const draft = await writeUseFit(type, mapping[type].uses, verdicts, { client, now: new Date('2026-12-17T03:30:00Z') });
  assert.equal(calls.length, 1);
  assert.ok(!calls[0].tools, 'no web searches');
  assert.match(calls[0].system, /Judge the use, not the product overall/);
  assert.deepEqual(draft.issues, []);
  assert.equal(draft.status, 'pending');
  assert.ok(draft.cost.totalUsd > 0);
  assert.deepEqual(Object.keys(draft.useFit.verdicts).sort(), list.map((v) => v.slug).sort());

  const est = estimateUsd(rankingPrompt(type, mapping[type].uses, list), { products: list.length, uses: mapping[type].uses.length });
  assert.ok(est > 0.1 && est < 1, `estimate ${est}`);

  const store = memoryStore();
  for (const v of list) store.published.set(v.slug, v);
  await store.saveUseFit(draft);
  const approved = await approveUseFit(store, draft.id, { uses: usesOf(type), now: new Date('2026-12-18T00:00:00Z') });
  assert.equal(approved.status, 'approved');
  assert.equal(store.publishedUseFits.get(type).updated, '2026-12-18');
  await assert.rejects(approveUseFit(store, draft.id, { uses: usesOf(type) }), /already approved/);

  // A citation a verdict no longer has blocks approval.
  const second = { ...structuredClone(draft), id: 'headphones-2', status: 'pending' };
  second.useFit.uses.travel[0].reasons[0].sources = ['e42'];
  await store.saveUseFit(second);
  await assert.rejects(approveUseFit(store, 'headphones-2', { uses: usesOf(type) }), /Can't publish yet/);
  assert.equal((await rejectUseFit(store, 'headphones-2', { reason: 'no' })).status, 'rejected');
});

test('use ranking: a verdict added or updated since the ranking marks it out of date', () => {
  const f = fixture('headphones');
  assert.deepEqual(staleUseFit(f, verdicts), []);
  const newer = verdicts.map((v) => (v.slug === 'sony-wh-1000xm5' ? { ...v, updated: '2099-01-01' } : v));
  assert.deepEqual(staleUseFit(f, newer), ['sony-wh-1000xm5']);
});

test('links to uses: grouped by type, and a product gets only the uses that rank it, with its real position', () => {
  const pages = shownUses(mapping, useFits, verdicts);
  const groups = groupByType(pages);
  assert.deepEqual(groups.map((g) => g.type), [...new Set(pages.map((p) => p.type))]);
  assert.deepEqual(groups.flatMap((g) => g.pages), pages);
  assert.ok(groups.every((g) => g.pages.every((p) => p.type === g.type)));
  assert.deepEqual(groupByType([]), []);

  for (const v of verdicts) {
    const ranks = ranksForProduct(pages, v.slug);
    for (const { page, rank, total } of ranks) {
      assert.equal(page.picks[rank - 1].slug, v.slug);
      assert.equal(total, page.picks.length);
    }
    assert.deepEqual(ranks.map((r) => r.rank), ranks.map((r) => r.rank).sort((a, b) => a - b));
    assert.equal(ranks.length, pages.filter((p) => p.picks.some((x) => x.slug === v.slug)).length);
  }

  // Listed on the travel page as "not the best choice", so it has no rank there.
  const travel = pages.find((p) => p.slug === 'headphones-for-travel');
  assert.ok(travel.notFor.some((p) => p.slug === 'audio-technica-ath-m50x'));
  assert.ok(!ranksForProduct(pages, 'audio-technica-ath-m50x').some((r) => r.page === travel));
  // No use shown for speakers yet, and none for a type without a ranking.
  assert.deepEqual(ranksForProduct(pages, 'jbl-flip-6'), []);
  assert.deepEqual(ranksForProduct(pages, 'dyson-v15-detect-cordless-vacuum'), []);
});

test('folded types: no page per use, only sections of /best/<type> that every link points to', () => {
  assert.deepEqual(Object.keys(mapping).filter((t) => mapping[t].usePages), ['headphones']);
  const shown = shownUses(mapping, useFits, verdicts);
  const folded = shown.filter((u) => u.type === 'air-fryers');
  assert.ok(folded.length > 0);
  assert.ok(folded.every((u) => !u.live && u.path === `/best/air-fryers#${u.slug}`));
  assert.ok(shown.filter((u) => u.type === 'headphones').every((u) => u.live && u.path === `/best/${u.slug}`));
  assert.deepEqual(new Set(bestUsePages(mapping, useFits, verdicts).map((p) => p.type)), new Set(['headphones']));
  // Opting in is one flag.
  const optedIn = { ...mapping, 'air-fryers': { ...mapping['air-fryers'], usePages: true } };
  assert.equal(bestUsePages(optedIn, useFits, verdicts).filter((p) => p.type === 'air-fryers').length, folded.length);

  // IndexNow gets the page the sections are on, once.
  const urls = recentUrls([], { now: new Date(`${folded[0].rankedOn}T12:00:00Z`), usePages: folded });
  assert.deepEqual(urls, ['https://buyingverdict.com/best/air-fryers']);

  // One source list for all sections, every citation numbered.
  const { sources, number } = numberUseSources(folded);
  assert.deepEqual(sources.map((s) => number[s.key]), sources.map((_, i) => i + 1));
  for (const { v, reasons, weakSpot } of folded.flatMap((u) => u.picks)) {
    for (const id of [...reasons, weakSpot].flatMap((c) => c.sources)) assert.ok(number[`${v.slug}-${id}`]);
  }
});
