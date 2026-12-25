// The Buying Verdict score. Documented on /how-we-make-verdicts.
// score = 0.5 * E + 0.3 * O + 0.2 * R  (all on a 0-10 scale)
//   E = average expert score, each scaled to 0-10
//   O = share of owner opinions that are positive, divided by 10
//   R = reliability: 10 minus deductions for durability problems
//       owners report (1 minor or a single report, 3 repeated)
// Until a product has MIN_EXPERTS expert reviews and MIN_OWNER_OPINIONS
// owner opinions, the score is preliminary and uses E alone.

export const MIN_EXPERTS = 3;
export const MIN_OWNER_OPINIONS = 20;
export const WEIGHTS = { experts: 0.5, owners: 0.3, reliability: 0.2 };

export function labelFor(score) {
  if (score >= 8) return 'Buy';
  if (score >= 6) return 'Consider';
  return 'Skip';
}

const round1 = (n) => Math.round(n * 10) / 10;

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
    const O = v.owners.positiveShare / 10;
    const R = Math.max(0, 10 - (v.owners.reliabilityDeductions ?? 0));
    score = WEIGHTS.experts * E + WEIGHTS.owners * O + WEIGHTS.reliability * R;
  } else if (E !== null && expertCount >= MIN_EXPERTS) {
    score = E;
  }

  return {
    score: score === null ? null : round1(score),
    label: score === null ? null : labelFor(score),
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
