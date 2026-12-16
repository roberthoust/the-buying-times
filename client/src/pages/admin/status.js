// Plain-English status for /admin. Pure functions, so they are tested in
// tests/admin.test.js and shared by the list and the draft page.

// Which tab a draft belongs in.
export function bucketOf(draft) {
  if (draft.status === 'approved') return 'live';
  if (draft.status === 'rejected') return 'rejected';
  return 'review';
}

export const BUCKETS = [
  { key: 'review', label: 'Ready for you' },
  { key: 'live', label: 'Live on the site' },
  { key: 'stopped', label: 'Stopped' },
  { key: 'queue', label: 'Research queue' },
];

// One line under a draft's name: what it rests on.
export function basisLine(gate) {
  if (!gate) return '';
  const experts = `${gate.expertCount} expert ${gate.expertCount === 1 ? 'review' : 'reviews'}`;
  const owners = `${gate.ownerCount} owner ${gate.ownerCount === 1 ? 'opinion' : 'opinions'}`;
  return `Based on ${experts} and ${owners}`;
}

// The single status badge on a card or draft page.
export function statusBadge(draft) {
  if (draft.status === 'approved') return { text: 'Live', tone: 'live' };
  if (draft.status === 'rejected') return { text: 'Rejected', tone: 'muted' };
  const gate = draft.gate || {};
  const blockers = (gate.reasons || []).filter((r) => !/fact-check error/i.test(r));
  if (blockers.length) return { text: 'Can’t publish yet', tone: 'blocked' };
  if (draft.factCheckErrors > 0 || (gate.reasons || []).some((r) => /fact-check error/i.test(r))) {
    return { text: 'Check before publishing', tone: 'check' };
  }
  return { text: 'Ready to publish', tone: 'ready' };
}

// Turn the pipeline's gate reasons into plain sentences.
function plainReason(reason) {
  let m = reason.match(/(\d+) expert reviews? \(need (\d+)\)/i);
  if (m) return `Only ${m[1]} expert ${m[1] === '1' ? 'review' : 'reviews'} found. It needs ${m[2]}.`;
  m = reason.match(/(\d+) owner opinions? \(need (\d+)\)/i);
  if (m) return `Only ${m[1]} owner ${m[1] === '1' ? 'opinion' : 'opinions'} found. It needs ${m[2]}.`;
  return reason;
}

// What the editor must look at before approving, in plain words.
// kind: "must" items block approval until ticked; "fyi" items are worth a look.
export function checklistFor(draft) {
  const items = [];
  const gate = draft.gate || {};
  for (const r of gate.reasons || []) {
    if (/fact-check error/i.test(r)) continue; // listed one by one below
    items.push({ kind: 'blocker', text: plainReason(r) });
  }
  for (const p of draft.problems || []) items.push({ kind: 'blocker', text: `Format problem: ${p}` });

  const issues = draft.factCheck?.issues || [];
  for (const i of issues.filter((x) => x.severity === 'error')) {
    const score = i.claim?.match(/^Expert score for (.+)$/);
    items.push({
      kind: 'must',
      text: score ? `${score[1]}’s score couldn’t be confirmed on its review page. Open the review and check the score.` : `${i.problem}`,
      where: score ? null : i.where,
      link: score ? (i.problem.match(/https:\/\/\S+?(?=\s|$)/)?.[0] || null) : null,
    });
  }
  for (const i of issues.filter((x) => x.severity === 'warning')) {
    const score = i.claim?.match(/^Expert score for (.+)$/);
    items.push({ kind: 'fyi', text: score ? `${score[1]}: ${i.problem.replace(/^Corrected from the review page: /, 'corrected from its review page: ').replace(/^Removed: /, 'removed. ')}` : i.problem, where: score ? null : i.where });
  }

  if (draft.status === 'pending' && !draft.imageCandidate && !draft.hasLocalImage) {
    items.push({ kind: 'fyi', text: 'No new photo. If this product isn’t on the site yet, add one in “Photo” below, or publishing will ask for it.' });
  }
  return items;
}

// A stopped research run (queue item that failed), in plain words.
export function stoppedReason(error = '') {
  let m = error.match(/Only (\d+) expert reviews? (?:found |left[^(]*)\(need (\d+)\)/i);
  if (m) return `Found ${m[1]} of the ${m[2]} expert reviews needed. Big review sites may not cover it.`;
  m = error.match(/Only (\d+) owner opinions? found \(need (\d+)\)/i);
  if (m) return `Found ${m[1]} of the ${m[2]} owner opinions needed.`;
  return error || 'The run stopped.';
}

// The photo to show on a card: the draft's suggested photo, else the site's.
export function photoFor(draft) {
  if (draft.hasImageCandidate) return `/api/admin/drafts?id=${encodeURIComponent(draft.id)}&image=1&v=${encodeURIComponent(draft.photoSetAt || '')}`;
  return draft.image || null; // the site's photo; the card hides it if the file doesn't exist yet
}
