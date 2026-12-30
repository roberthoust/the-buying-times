// Measures how well a model sorts owner comments, against answers checked by
// hand (tests/eval/comment-labels.json). Only comment ids and labels are kept
// in the repository; the text is fetched again when the test runs.
export function gradeComments(labels, classes) {
  const got = new Map(classes.map((c) => [c.id, c]));
  const n = { graded: 0, ownerRight: 0, ownerMissed: 0, ownerExtra: 0, both: 0, sentimentRight: 0, problemRight: 0, brokeMissed: 0, brokeExtra: 0 };
  const wrong = [];
  for (const want of labels) {
    const c = got.get(want.id);
    if (!c) continue; // deleted since it was labeled
    n.graded += 1;
    if (want.owner !== c.isOwnerOpinion) {
      n[want.owner ? 'ownerMissed' : 'ownerExtra'] += 1;
      wrong.push({ id: want.id, want: want.owner ? 'owner' : 'not an owner', got: c.isOwnerOpinion ? 'owner' : 'not an owner' });
      continue;
    }
    if (!want.owner) continue;
    n.ownerRight += 1;
    n.both += 1;
    if (want.sentiment === c.sentiment) n.sentimentRight += 1;
    else wrong.push({ id: want.id, want: want.sentiment, got: c.sentiment });
    if (want.problem === c.problem) n.problemRight += 1;
    else wrong.push({ id: want.id, want: want.problem, got: c.problem });
    if (want.problem === 'broke' && c.problem !== 'broke') n.brokeMissed += 1;
    if (want.problem !== 'broke' && c.problem === 'broke') n.brokeExtra += 1;
  }
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);
  return {
    ...n,
    precision: pct(n.ownerRight, n.ownerRight + n.ownerExtra),
    recall: pct(n.ownerRight, n.ownerRight + n.ownerMissed),
    sentiment: pct(n.sentimentRight, n.both),
    problem: pct(n.problemRight, n.both),
    wrong,
  };
}

// The same comments every time for the same list: sorted by a hash of the id.
export function sampleComments(comments, size) {
  const hash = (s) => [...s].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261);
  return [...comments].sort((a, b) => hash(a.id) - hash(b.id) || a.id.localeCompare(b.id)).slice(0, size);
}
