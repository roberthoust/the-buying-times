// Plain-English status mapping for /admin (src/pages/admin/status.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { basisLine, bucketOf, checklistFor, photoFor, ratingChecksFor, statusBadge, stoppedReason, withExpertScore } from '../src/pages/admin/status.js';

const gate = (o = {}) => ({ ready: true, reasons: [], score: 7.4, label: 'Consider', expertCount: 4, ownerCount: 120, ...o });

test('admin: drafts land in the right tab and an approved draft never says "not publishable"', () => {
  assert.equal(bucketOf({ status: 'pending' }), 'review');
  assert.equal(bucketOf({ status: 'approved' }), 'live');
  assert.equal(bucketOf({ status: 'rejected' }), 'rejected');
  // Approved before the fix: the saved gate still says not ready. The badge must say Live.
  assert.deepEqual(statusBadge({ status: 'approved', gate: gate({ ready: false, reasons: ['1 fact-check error(s) to fix.'] }) }), { text: 'Live', tone: 'live' });
  assert.equal(statusBadge({ status: 'pending', gate: gate(), hasLocalImage: true }).text, 'Ready to publish');
  assert.equal(statusBadge({ status: 'pending', gate: gate() }).text, 'Needs a photo');
  assert.equal(statusBadge({ status: 'pending', gate: gate({ ready: false, reasons: ['1 fact-check error(s) to fix.'] }), factCheckErrors: 1 }).text, 'Needs your decision');
  assert.equal(statusBadge({ status: 'pending', gate: gate({ ready: false, reasons: ['Only 2 expert reviews (need 3).'] }) }).text, 'Can’t publish yet');
  assert.equal(basisLine(gate({ expertCount: 1, ownerCount: 26 })), 'Based on 1 expert review and 26 owner opinions');
});

test('admin: the checklist puts problems in plain words', () => {
  const draft = {
    status: 'pending',
    hasLocalImage: true,
    gate: gate({ ready: false, reasons: ['1 fact-check error(s) to fix.'] }),
    factCheck: { issues: [
      { severity: 'error', where: "sources (Tom's Guide)", claim: "Expert score for Tom's Guide", problem: 'Expert score not verified: the page text shows none. Open https://www.tomsguide.com/reviews/x and check the score before approving.' },
      { severity: 'error', where: 'verdict.bestFor[1]', claim: 'Great for Android', problem: 'No source mentions Android.' },
      { severity: 'warning', where: 'sources (SoundGuys)', claim: 'Expert score for SoundGuys', problem: 'Corrected from the review page: score: research said no published score, the page says 8.6/10.' },
    ] },
  };
  const items = checklistFor(draft);
  assert.deepEqual(items.map((i) => i.kind), ['must', 'must', 'fyi']);
  assert.match(items[0].text, /^Tom's Guide: its review page couldn’t be checked/); // no score known for it
  assert.equal(items[0].link, 'https://www.tomsguide.com/reviews/x');
  assert.equal(items[1].where, 'verdict.bestFor[1]');
  assert.match(items[2].text, /^SoundGuys: corrected from its review page/);

  const thin = checklistFor({ status: 'pending', gate: gate({ ready: false, reasons: ['Only 12 owner opinions (need 20).'] }) });
  assert.deepEqual(thin.map((i) => [i.kind, i.text]), [
    ['blocker', 'Only 12 owner opinions found. It needs 20.'],
    ['fyi', 'No new photo. If this product isn’t on the site yet, add one in “Photo” below, or publishing will ask for it.'],
  ]);
});

test('admin: stopped runs and photos', () => {
  assert.equal(stoppedReason('Only 2 expert reviews found (need 3). Stopped before writing to save money.'), 'Found 2 of the 3 expert reviews needed. Big review sites may not cover it.');
  assert.equal(stoppedReason('Only 17 owner opinions found (need 20).'), 'Found 17 of the 20 owner opinions needed.');
  assert.equal(stoppedReason('YouTube API search failed: 403'), 'YouTube API search failed: 403');
  assert.match(photoFor({ id: 'a-1', hasImageCandidate: true, photoSetAt: 't' }), /^\/api\/admin\/drafts\?id=a-1&image=1&v=t$/);
  assert.equal(photoFor({ id: 'a-1', image: '/images/reviews/a/cover.jpg', hasLocalImage: true }), '/images/reviews/a/cover.jpg');
  assert.equal(photoFor({ id: 'a-1' }), null);
});

test('admin: a run stopped after removing summary pages reads plainly', () => {
  assert.equal(stoppedReason('Only 2 expert reviews left after removing pages that only summarize other reviews (need 3). Stopped before writing to save money.'), 'Found 2 of the 3 expert reviews needed. Big review sites may not cover it.');
  const items = checklistFor({ status: 'pending', hasLocalImage: true, gate: { ready: true, reasons: [] }, factCheck: { issues: [{ severity: 'warning', where: 'sources (HiFiRated)', claim: 'Expert score for HiFiRated', problem: 'Removed: This page summarizes or averages other people’s reviews instead of testing the product itself, so it was removed from the expert reviews.' }] } });
  assert.match(items[0].text, /^HiFiRated: removed\. This page summarizes/);
});

test('admin: a rating to check names the exact score, and can be changed in place', () => {
  const url = 'https://www.tomsguide.com/us/corsair-m55-rgb-pro,review-6570.html';
  const verdict = { slug: 'corsair-m55-rgb-pro', sources: [
    { id: 'e1', type: 'expert', outlet: "Tom's Guide", url, score: { value: 4, scale: 5, basis: 'published', label: 'Published score: 4/5' } },
    { id: 'e2', type: 'expert', outlet: 'GamesRadar', url: 'https://www.gamesradar.com/x/', score: { value: 8, scale: 10, basis: 'editor', label: 'Editor reading' } },
  ] };
  const draft = {
    status: 'pending', hasLocalImage: true, verdict,
    gate: gate({ ready: false, reasons: ['1 fact-check error(s) to fix.'] }),
    factCheck: { issues: [{ severity: 'error', where: "sources (Tom's Guide)", claim: "Expert score for Tom's Guide", problem: `Expert score not verified: Research found a published score of 4/5, but the page text shows none (star ratings are often images). Kept 4/5. Open ${url} and check the score before approving.` }] },
  };
  const [item] = checklistFor(draft);
  assert.equal(item.outlet, "Tom's Guide");
  assert.deepEqual(item.rating, { value: 4, scale: 5, text: '4/5 (4 out of 5 stars)', short: '4 / 5' });
  assert.match(item.text, /^Tom's Guide: check that the review gives it 4\/5 \(4 out of 5 stars\)/);
  assert.equal(item.link, url); // full URL, comma included
  assert.deepEqual(ratingChecksFor(draft), [{ outlet: "Tom's Guide", short: '4/5' }]); // for the list card
  assert.deepEqual(ratingChecksFor({ ...draft, status: 'approved' }), []);

  // The list summary has no sources: the score comes from the fact-check note.
  const fromNote = checklistFor({ ...draft, verdict: undefined })[0];
  assert.equal(fromNote.rating.short, '4 / 5');

  // "The review shows a different score": only that expert changes, saved as printed.
  const fixed = withExpertScore(verdict, { url, outlet: "Tom's Guide" }, 3.5, 5);
  assert.deepEqual(fixed.sources[0].score, { value: 3.5, scale: 5, basis: 'published', label: 'Published score: 3.5/5' });
  assert.equal(fixed.sources[1], verdict.sources[1]);
  assert.equal(verdict.sources[0].score.value, 4); // the original is not changed
  assert.match(checklistFor({ ...draft, verdict: fixed })[0].text, /gives it 3\.5\/5/);
});

test('admin: "I can’t check this score" stops showing and counting it, and the gate says if too few are left', async () => {
  const { dropExpertScore } = await import('../pipeline/review.js');
  const { memoryStore } = await import('./fakes.js');
  const { scoreBasis } = await import('../src/lib/score.js');
  const expert = (id, outlet, value, scale, basis = 'published') => ({ id, type: 'expert', outlet, url: `https://${id}.example/review`, title: 'Review', checked: '2026-12-16', score: { value, scale, basis, label: `Published score: ${value}/${scale}` } });
  const verdict = {
    slug: 'acme-fryer', productName: 'Acme Fryer', brand: 'Acme', amazon: { asin: 'B000TEST01' },
    verdict: { summary: 'RTINGS gives it 7.7/10.', bestFor: [], skipIf: [] },
    owners: { opinionsCount: 30, positiveShare: 80, reliabilityDeductions: 0 },
    sources: [expert('e1', 'RTINGS.com', 7.7, 10), expert('e2', 'TechRadar', 4, 5), expert('e3', 'Real Homes', 4.5, 5), expert('e4', 'Tom’s Guide', 6, 10)],
  };
  const issue = { severity: 'error', claim: 'Expert score for RTINGS.com', where: null, problem: 'Expert score not verified: Research found a published score of 7.7/10. Open https://e1.example/review and check.' };
  const store = memoryStore();
  await store.saveDraft({ id: 'd1', status: 'pending', verdict, factCheck: { issues: [issue] }, scoreChecks: [{ url: 'https://e1.example/review', outlet: 'RTINGS.com', status: 'unverified' }], gate: { ready: false } });

  const after = await dropExpertScore(store, 'd1', { url: 'https://e1.example/review', outlet: 'RTINGS.com' });
  const rtings = after.verdict.sources.find((s) => s.id === 'e1');
  assert.equal(rtings.score, undefined); // still listed, no score
  assert.equal(after.gate.expertCount, 3);
  assert.ok(!after.gate.reasons.some((r) => /fact-check|expert/.test(r)), after.gate.reasons.join(' ')); // the error is now a note
  assert.equal(after.scoreChecks[0].status, 'excluded');
  const notes = checklistFor(after);
  assert.equal(notes.filter((i) => i.kind === 'must').length, 0);
  assert.ok(notes.some((i) => i.kind === 'fyi' && /RTINGS\.com: Score not shown/.test(i.text)));
  assert.ok(notes.some((i) => i.kind === 'fyi' && /still mentions 7\.7\/10/.test(i.text)), 'warns that the text quotes the number');

  // Dropping another leaves 2 scored reviews: the gate blocks publishing.
  const two = await dropExpertScore(store, 'd1', { outlet: 'TechRadar' });
  assert.equal(two.gate.ready, false);
  assert.match(two.gate.reasons.join(' '), /Only 2 scored expert reviews \(need 3\)/);
  assert.match(scoreBasis(undefined), /Score not shown/);
});

test('sources: a page that is both an expert review and a spec source keeps its expert id', async () => {
  const { buildSources } = await import('../pipeline/sources.js');
  const url = 'https://www.techradar.com/review';
  const { sources, byUrl } = buildSources({
    research: {
      expertReviews: [{ outlet: 'TechRadar', title: 'Review', url, recommendation: 'recommends' }],
      specSources: [{ outlet: 'TechRadar', title: 'Review', url, specs: [] }, { outlet: 'Acme', title: 'Specs', url: 'https://acme.example/specs', specs: [] }],
    },
    owners: { videoNotes: [], videos: [] }, ownerComments: [], today: '2026-12-16',
  });
  assert.equal(byUrl.get(url), 'e1'); // opinions from this page cite the review, not "specs"
  assert.deepEqual(sources.filter((s) => s.type === 'spec').map((s) => s.url), ['https://acme.example/specs']);
});

test('verdict page: "How we got it" says a score came from the review\'s conclusion, not from an editor', async () => {
  const { scoreBasis } = await import('../src/lib/score.js');
  assert.equal(scoreBasis({ basis: 'editor', label: 'Editor reading of the review: Mixed' }), 'From the review’s conclusion: Mixed');
  assert.equal(scoreBasis({ basis: 'editor', label: 'Mixed' }), 'From the review’s conclusion: Mixed');
  assert.equal(scoreBasis({ basis: 'published', label: 'Published score: 4/5' }), 'Published score: 4/5');
});

test('fixes: one page listed as review and specs is merged automatically, and the item becomes a note', async () => {
  const { autoFix, mergeSources, fixItem } = await import('../pipeline/review.js');
  const { itemPath, editableItem } = await import('../src/lib/fixes.js');
  const { memoryStore } = await import('./fakes.js');
  const url = 'https://www.techradar.com/review';
  const verdict = {
    slug: 'acme-cans', productName: 'Acme Cans', brand: 'Acme', amazon: { asin: 'B000TEST01' },
    verdict: { summary: 'Good.', bestFor: [{ text: 'Quiet trains.', sources: ['e1', 's1'] }], skipIf: [] },
    experts: { summary: 'Liked.', points: [{ heading: 'Design', text: 'TechRadar scores design 5/5.', sources: ['s1'] }] },
    owners: { opinionsCount: 30, positiveShare: 80, reliabilityDeductions: 0, summary: 'Fine.', praises: [], complaints: [], problemsOverTime: [] },
    disagreements: [],
    specs: [{ label: 'Battery', value: '24 h (ANC on); SoundGuys measured 27 h 37 min', source: 's1' }],
    alternatives: [],
    sources: [
      { id: 'e1', type: 'expert', outlet: 'Tom’s Guide', url: 'https://tg.example/r', title: 'R', checked: '2026-12-16', score: { value: 4, scale: 5, basis: 'published', label: 'Published score: 4/5' } },
      { id: 'e2', type: 'expert', outlet: 'TechRadar', url, title: 'R', checked: '2026-12-16', score: { value: 9, scale: 10, basis: 'editor', label: 'Editor reading of the review: Highly recommends' } },
      { id: 'e4', type: 'expert', outlet: 'SoundGuys', url: 'https://sg.example/r', title: 'R', checked: '2026-12-16', score: { value: 8.2, scale: 10, basis: 'published', label: 'Published score: 8.2/10' } },
      { id: 's1', type: 'spec', outlet: 'TechRadar', url, title: 'R', checked: '2026-12-16' },
    ],
  };
  const sourceIssue = { severity: 'error', where: 'sources / all TechRadar expert claims (e.g. bestFor[0], experts.points[0])', claim: 'TechRadar opinions cited to s1', problem: 's1 is the TechRadar spec source. Expert claims should cite e2.' };
  const specIssue = { severity: 'error', where: 'specs[0] (Battery)', claim: 'Battery', problem: 'The 27 h 37 min measurement comes from SoundGuys (e4), not s1.', fix: { text: '24 hours (ANC on)', sources: ['e2'] } };

  // Paths from the fact-check's "where".
  assert.equal(itemPath(sourceIssue.where), 'verdict.bestFor[0]');
  assert.equal(itemPath('specs[2] (Battery)'), 'specs[2]');
  assert.deepEqual(editableItem(verdict, specIssue.where), { path: 'specs[0]', kind: 'spec', label: 'Battery', text: '24 h (ANC on); SoundGuys measured 27 h 37 min', sources: ['s1'] });

  // In the pipeline: merged without asking, and left as notes.
  const auto = autoFix(verdict, { issues: [sourceIssue, specIssue] });
  assert.deepEqual(auto.verdict.experts.points[0].sources, ['e2']);
  assert.deepEqual(auto.verdict.verdict.bestFor[0].sources, ['e1', 'e2']);
  assert.equal(auto.verdict.specs[0].source, 'e2');
  assert.ok(!auto.verdict.sources.some((s) => s.id === 's1'));
  assert.equal(auto.issues[0].severity, 'warning');
  assert.match(auto.issues[0].problem, /^Auto-fixed: /);
  assert.equal(auto.issues[1], specIssue); // not mechanical: left for manual review
  assert.ok(auto.issues.some((i) => /listed twice/.test(i.problem)));

  // In /admin, for a draft made before: the checklist offers the merge, the
  // spec row offers the suggested fix and an edit form; applying them clears both.
  const store = memoryStore();
  await store.saveDraft({ id: 'b1', status: 'pending', verdict, factCheck: { issues: [sourceIssue, specIssue] }, gate: { ready: false } });
  const items = checklistFor(await store.getDraft('b1')).filter((i) => i.kind === 'must');
  assert.ok(items[0].merge);
  assert.deepEqual(items[1].fix, { before: '24 h (ANC on); SoundGuys measured 27 h 37 min', after: '24 hours (ANC on)', sources: ['e2'] });
  // "Edit yourself" starts from the suggested fix, with the current text shown as "Now:".
  assert.deepEqual(items[1].editStart, { path: 'specs[0]', kind: 'spec', label: 'Battery', text: '24 hours (ANC on)', sources: ['e2'], now: '24 h (ANC on); SoundGuys measured 27 h 37 min' });
  const merged = await mergeSources(store, 'b1');
  const left = checklistFor(merged).filter((i) => i.kind === 'must');
  assert.equal(left.length, 1);
  const done = await fixItem(store, 'b1', { index: left[0].index, suggested: true });
  assert.equal(done.verdict.specs[0].value, '24 hours (ANC on)');
  assert.equal(checklistFor(done).filter((i) => i.kind === 'must').length, 0);
  assert.ok(!done.gate.reasons.some((r) => /fact-check/.test(r)));

  // Editing by hand: unknown sources are dropped, and empty text is refused.
  await store.saveDraft({ id: 'b2', status: 'pending', verdict, factCheck: { issues: [specIssue] }, gate: { ready: false } });
  await assert.rejects(fixItem(store, 'b2', { index: 0, text: ' ', sources: ['e1'] }), /can’t be empty/);
  await assert.rejects(fixItem(store, 'b2', { index: 0, text: '24 hours', sources: ['zz9'] }), /at least one source/);
  const hand = await fixItem(store, 'b2', { index: 0, text: '24 hours (ANC on)', sources: ['e4'] });
  assert.deepEqual(hand.verdict.specs[0], { label: 'Battery', value: '24 hours (ANC on)', source: 'e4' });
  assert.match(hand.factCheck.issues[0].problem, /^Edited by the editor \(specs\[0\]\)/);
});

test('edit live page: copies what is live into a draft, any line can be edited, and approving updates the same page', async () => {
  const { approveDraft, editItem, editLive } = await import('../pipeline/review.js');
  const { editableItems } = await import('../src/lib/fixes.js');
  const { memoryStore } = await import('./fakes.js');
  const expert = (id, outlet, value) => ({ id, type: 'expert', outlet, url: `https://${id}.example/r`, title: 'R', checked: '2026-12-01', score: { value, scale: 10, basis: 'published', label: `Published score: ${value}/10` } });
  const live = {
    slug: 'acme-cans', productName: 'Acme Cans', title: 'Acme Cans', brand: 'Acme', category: 'tech', subcategory: 'headphones', image: '/images/reviews/acme-cans/cover.jpg', amazon: { asin: 'B000TEST01' }, published: '2026-12-01', updated: '2026-12-01', editorNotes: 'My own notes.',
    verdict: { summary: 'Good.', bestFor: [{ text: 'Trains.', sources: ['e1'] }], skipIf: [] },
    experts: { summary: 'Liked.', points: [] },
    owners: { opinionsCount: 30, positiveShare: 80, reliabilityDeductions: 0, summary: 'Fine.', praises: [], complaints: [], problemsOverTime: [] },
    disagreements: [], specs: [{ label: 'Battery', value: '24 h', source: 'e1' }], alternatives: [],
    sources: [expert('e1', 'A', 8), expert('e2', 'B', 7), expert('e3', 'C', 9)],
  };
  const store = memoryStore();
  await store.saveDraft({ id: 'acme-cans-1', status: 'approved', verdict: live, factCheck: { issues: [] }, gate: { ready: true } });
  store.published.set('acme-cans', structuredClone(live));

  const copy = await editLive(store, 'acme-cans-1', { now: new Date('2026-12-16T08:00:00Z') });
  assert.equal(copy.status, 'pending');
  assert.equal(copy.editOf, 'acme-cans-1');
  assert.equal(copy.verdict.slug, 'acme-cans');
  assert.equal((await editLive(store, 'acme-cans-1')).id, copy.id); // one open edit per product
  await assert.rejects(editLive(store, copy.id), /Only a published verdict/);

  assert.deepEqual(editableItems(copy.verdict).map((i) => i.path), ['verdict.bestFor[0]', 'specs[0]']);
  const edited = await editItem(store, copy.id, { path: 'specs[0]', text: '24 hours (ANC on)', sources: ['e2'] });
  assert.deepEqual(edited.verdict.specs[0], { label: 'Battery', value: '24 hours (ANC on)', source: 'e2' });
  await assert.rejects(editItem(store, copy.id, { path: 'sources[0]', text: 'x', sources: ['e1'] }), /can’t be edited here/);

  const done = await approveDraft(store, copy.id, { now: new Date('2026-12-16T09:00:00Z') });
  const page = store.published.get('acme-cans');
  assert.equal(page.specs[0].value, '24 hours (ANC on)');
  assert.equal(page.published, '2026-12-01'); // keeps the first publish date
  assert.equal(page.updated, '2026-12-16');
  assert.equal(page.editorNotes, 'My own notes.');
  assert.equal(done.status, 'approved');
  assert.equal((await store.getDraft('acme-cans-1')).supersededBy, copy.id);
  assert.equal(bucketOf(await store.getDraft('acme-cans-1')), 'replaced'); // the Live tab shows only the newest
});

test('research: deal posts are not reviews, and per-feature scores (RTINGS) are not an overall score', async () => {
  const { isDealPost } = await import('../pipeline/steps/research.js');
  assert.equal(isDealPost({ title: 'This Ninja air fryer always goes on sale for Cyber Monday, but it’s not the one you should buy', url: 'https://www.tomsguide.com/home/air-fryers/this-ninja-air-fryer-always-goes-on-sale-for-cyber-monday-but-its-not-the-one-you-should-buy' }), true);
  assert.equal(isDealPost({ title: 'Ninja AF101 review', url: 'https://www.techradar.com/reviews/ninja-air-fryer-af100uk' }), false);
  assert.equal(isDealPost({ title: 'Bose QC Ultra review', url: 'https://www.tomsguide.com/reviews/bose-quietcomfort-ultra-headphones' }), false);

  // In /admin: "use the review's wording" keeps it counting as an estimated score.
  const { dropExpertScore } = await import('../pipeline/review.js');
  const { memoryStore } = await import('./fakes.js');
  const store = memoryStore();
  const src = { id: 'e1', type: 'expert', outlet: 'RTINGS.com', url: 'https://www.rtings.com/x', title: 'R', checked: '2026-12-16', score: { value: 7.7, scale: 10, basis: 'published', label: 'Published score: 7.7/10' } };
  await store.saveDraft({ id: 'n1', status: 'pending', verdict: { slug: 'x', verdict: {}, owners: {}, sources: [src] }, factCheck: { issues: [{ severity: 'error', claim: 'Expert score for RTINGS.com', where: null, problem: 'Kept 7.7/10.' }] }, gate: {} });
  const d = await dropExpertScore(store, 'n1', { outlet: 'RTINGS.com', recommendation: 'recommends' });
  assert.deepEqual(d.verdict.sources[0].score, { value: 8, scale: 10, basis: 'editor', label: 'Editor reading of the review: Recommends' });
  assert.match(d.factCheck.issues.at(-1).problem, /wording instead \(Recommends\)/);
  await assert.rejects(dropExpertScore(store, 'n1', { outlet: 'RTINGS.com', recommendation: 'loves_it' }), /Pick how the review sounds/);
});
