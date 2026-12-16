// Plain-English status mapping for /admin (src/pages/admin/status.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { basisLine, bucketOf, checklistFor, photoFor, statusBadge, stoppedReason } from '../src/pages/admin/status.js';

const gate = (o = {}) => ({ ready: true, reasons: [], score: 7.4, label: 'Consider', expertCount: 4, ownerCount: 120, ...o });

test('admin: drafts land in the right tab and an approved draft never says "not publishable"', () => {
  assert.equal(bucketOf({ status: 'pending' }), 'review');
  assert.equal(bucketOf({ status: 'approved' }), 'live');
  assert.equal(bucketOf({ status: 'rejected' }), 'rejected');
  // Approved before the fix: the saved gate still says not ready. The badge must say Live.
  assert.deepEqual(statusBadge({ status: 'approved', gate: gate({ ready: false, reasons: ['1 fact-check error(s) to fix.'] }) }), { text: 'Live', tone: 'live' });
  assert.equal(statusBadge({ status: 'pending', gate: gate() }).text, 'Ready to publish');
  assert.equal(statusBadge({ status: 'pending', gate: gate({ ready: false, reasons: ['1 fact-check error(s) to fix.'] }), factCheckErrors: 1 }).text, 'Check before publishing');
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
  assert.match(items[0].text, /^Tom's Guide’s score couldn’t be confirmed/);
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
