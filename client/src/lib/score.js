// The Buying Verdict score. Documented on /how-we-make-verdicts.
// score = 0.5 * E + 0.3 * O + 0.2 * R  (all on a 0-10 scale)
//   E = average expert score, each scaled to 0-10
//   O = share of owner opinions that are positive, divided by 10;
//       a mixed opinion counts as half a positive one
//   R = reliability: 10 minus a deduction that grows with the share of
//       owners who report a failure (see reliabilityDeduction)
// Until a product has MIN_EXPERTS expert reviews and MIN_OWNER_OPINIONS
// owner opinions, the score is preliminary and uses E alone.

import { publisherOf } from './publishers.js';

export const MIN_EXPERTS = 3;
export const MIN_OWNER_OPINIONS = 20;
// With less evidence than this the label still follows the score, but the page
// says "low confidence" and what is thin.
export const SOLID_EVIDENCE = { experts: 4, publishers: 2, owners: 30 };
// High confidence: solid evidence, and at least this many owners.
export const HIGH_CONFIDENCE_OWNERS = 100;
export const WEIGHTS = { experts: 0.5, owners: 0.3, reliability: 0.2 };

export function labelFor(score) {
  if (score >= 8) return 'Buy';
  if (score >= 6) return 'Consider';
  return 'Skip';
}

const round1 = (n) => Math.round(n * 10) / 10;

// Points off the reliability score: 1 for every 2.5% of owners whose own unit
// broke, up to 10. Wear (peeling pads, a weaker battery) counts half. It is a
// share, not a count, so a product isn't marked down for having more owners.
export const FAILURE_SHARE_PER_POINT = 2.5;
export function reliabilityDeduction({ broke = 0, wore = 0, total = 0 }) {
  if (!total) return 0;
  const share = ((broke + wore / 2) / total) * 100;
  return Math.min(10, round1(share / FAILURE_SHARE_PER_POINT));
}

export function scaledExpertScores(sources = []) {
  return sources
    .filter((s) => s.type === 'expert' && s.score && typeof s.score.value === 'number')
    .map((s) => ({ id: s.id, outlet: s.outlet, value: round1((s.score.value / s.score.scale) * 10) }));
}

export function computeVerdict(v) {
  const experts = scaledExpertScores(v.sources);
  const expertCount = experts.length;
  const ownerCount = v.owners?.opinionsCount ?? 0;
  const E = expertCount ? experts.reduce((sum, e) => sum + e.value, 0) / expertCount : null;

  const hasOwnerShare = typeof v.owners?.positiveShare === 'number';
  const complete = expertCount >= MIN_EXPERTS && ownerCount >= MIN_OWNER_OPINIONS && hasOwnerShare;

  let score = null;
  if (complete) {
    // Verdicts made before mixed opinions were counted have no mixedShare.
    const O = (v.owners.positiveShare + (v.owners.mixedShare ?? 0) / 2) / 10;
    const R = Math.max(0, 10 - (v.owners.reliabilityDeductions ?? 0));
    score = WEIGHTS.experts * E + WEIGHTS.owners * O + WEIGHTS.reliability * R;
  } else if (E !== null && expertCount >= MIN_EXPERTS) {
    score = E;
  }

  const publisherCount = new Set((v.sources || []).filter((s) => s.type === 'expert' && s.score).map((s) => publisherOf(s.url))).size;
  // What the evidence lacks to be solid, in words for the page.
  const missing = [
    expertCount < SOLID_EVIDENCE.experts && `${SOLID_EVIDENCE.experts} expert reviews (it has ${expertCount})`,
    publisherCount < SOLID_EVIDENCE.publishers && `reviews from ${SOLID_EVIDENCE.publishers} different publishers (it has ${publisherCount})`,
    ownerCount < SOLID_EVIDENCE.owners && `${SOLID_EVIDENCE.owners} owner opinions (it has ${ownerCount})`,
  ].filter(Boolean);
  const rounded = score === null ? null : round1(score);
  const earned = rounded === null ? null : labelFor(rounded);
  const heldBack = earned === 'Buy' && Boolean(v.recall); // a recalled product is never a Buy

  return {
    score: rounded,
    label: heldBack ? 'Consider' : earned,
    heldBack,
    missing,
    confidence: missing.length || !complete ? 'low' : ownerCount >= HIGH_CONFIDENCE_OWNERS ? 'high' : 'medium',
    publisherCount,
    preliminary: !complete,
    expertCount,
    ownerCount,
    experts,
  };
}



// "How we got it" for one expert review. Without a printed score, the AI reads
// what the review concludes. Saved labels read "Recommends" or "Editor reading
// of the review: Recommends"; the page shows neither prefix.
export function scoreBasis(score) {
  if (!score) return 'Score not shown: we couldn’t check it on the review page';
  if (score.basis === 'published') return score.label;
  return `From the review’s conclusion: ${score.label.replace(/^Editor reading of the review: /, '')}`;
}
