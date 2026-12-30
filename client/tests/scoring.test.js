import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeVerdict, reliabilityDeduction } from '../src/lib/score.js';
import { ownerStatsFrom } from '../pipeline/run.js';

const verdict = (expert, owners) => ({
  sources: [1, 2, 3, 4].map((i) => ({ id: `e${i}`, type: 'expert', outlet: `E${i}`, url: `https://e${i}.test/x`, score: { value: expert, scale: 10 } })),
  owners: { opinionsCount: 100, ...owners },
});

test('reliability: the share of owners counts, not how many there are', () => {
  assert.equal(reliabilityDeduction({ broke: 3, total: 120 }), 1);
  assert.equal(reliabilityDeduction({ broke: 6, total: 240 }), 1);
  assert.equal(reliabilityDeduction({ broke: 12, total: 100 }), 4.8);
  assert.equal(reliabilityDeduction({ wore: 12, total: 100 }), 2.4);
  assert.equal(reliabilityDeduction({ broke: 60, total: 100 }), 10);
  assert.equal(reliabilityDeduction({ total: 0 }), 0);
});

test('a mixed opinion counts as half a positive one', () => {
  const score = (o) => computeVerdict(verdict(8, { reliabilityDeductions: 0, ...o })).score;
  assert.equal(score({ positiveShare: 60, mixedShare: 40 }), score({ positiveShare: 80, mixedShare: 0 }));
  // Verdicts without a mixed share keep the score they had.
  assert.equal(score({ positiveShare: 60 }), 7.8);
});

test('the labels cover the whole range: good evidence is Buy, bad evidence is Skip', () => {
  assert.equal(computeVerdict(verdict(9, { positiveShare: 75, mixedShare: 15, reliabilityDeductions: 1 })).label, 'Buy');
  assert.equal(computeVerdict(verdict(7.5, { positiveShare: 50, mixedShare: 20, reliabilityDeductions: 2 })).label, 'Consider');
  assert.equal(computeVerdict(verdict(6, { positiveShare: 30, mixedShare: 20, reliabilityDeductions: 5 })).label, 'Skip');
});

test('owner stats: mixed opinions and failures are counted from comments and owner videos', () => {
  const comments = Array.from({ length: 30 }, (_, i) => ({ id: `c${i}`, videoId: 'v' }));
  const classes = comments.map((c, i) => ({
    id: c.id, isOwnerOpinion: i < 24, sentiment: i < 12 ? 'positive' : i < 18 ? 'mixed' : 'negative',
    problem: i === 0 || i === 29 ? 'broke' : i === 1 ? 'wore' : 'none',
  }));
  const stats = ownerStatsFrom({ comments, classes, videoNotes: [{ videoId: 'v', isOwnerReview: true, ownUnit: 'broke', wouldRecommend: 'mixed' }] });
  assert.equal(stats.count, 25);
  assert.equal(stats.positiveShare, 48);
  assert.equal(stats.mixedShare, 28);
  assert.deepEqual(stats.failures, { broke: 2, wore: 1 }); // c29 isn't an owner
  assert.equal(stats.reliabilityDeductions, 4);
});

test('a Buy needs 4 experts, 2 publishers and 30 owners; the score itself never changes', () => {
  const good = verdict(9, { positiveShare: 90, reliabilityDeductions: 0 });
  const full = computeVerdict(good);
  assert.deepEqual([full.label, full.confidence, full.heldBack, full.missing], ['Buy', 'high', false, []]);
  const check = (v, missing) => {
    const c = computeVerdict(v);
    assert.deepEqual([c.score, c.label, c.confidence, c.heldBack], [full.score, 'Consider', 'low', true]);
    assert.equal(c.missing.length, 1);
    assert.match(c.missing[0], missing);
  };
  check({ ...good, sources: good.sources.slice(0, 3) }, /^4 expert reviews \(it has 3\)/);
  check({ ...good, sources: good.sources.map((s, i) => ({ ...s, url: `https://www.${['techradar', 'tomsguide', 't3', 'whathifi'][i]}.com/x` })) }, /2 different publishers \(it has 1\)/);
  check({ ...good, owners: { ...good.owners, opinionsCount: 29 } }, /^30 owner opinions \(it has 29\)/);
  assert.equal(computeVerdict({ ...good, owners: { ...good.owners, opinionsCount: 30 } }).confidence, 'medium');
});

test('a recalled product is never a Buy, and thin evidence never lifts a Skip', () => {
  const good = verdict(9, { positiveShare: 90, reliabilityDeductions: 0 });
  assert.equal(computeVerdict({ ...good, recall: { title: 'x', date: '2026-01-01', url: 'https://x.test' } }).label, 'Consider');
  assert.equal(computeVerdict(verdict(5, { positiveShare: 20, reliabilityDeductions: 6, opinionsCount: 20 })).label, 'Skip');
});
