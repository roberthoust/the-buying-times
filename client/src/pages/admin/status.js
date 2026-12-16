// Plain-English status for /admin. Pure functions, so they are tested in
// tests/admin.test.js and shared by the list and the draft page.
import { answeredByMerge, duplicateSources, editableItem, itemPath, sectionOf } from '../../lib/fixes.js';

// Which tab a draft belongs in.
export function bucketOf(draft) {
  if (draft.status === 'approved') return draft.supersededBy ? 'replaced' : 'live';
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
  const byId = Object.fromEntries((draft.verdict?.sources || []).map((s) => [s.id, s]));
  // What each source says on the point, so the editor needn't open every link.
  const evidenceOf = (i) => (i.evidence || []).map((e) => ({
    ...e,
    outlet: byId[e.source]?.outlet || e.source,
    url: byId[e.source]?.url || null,
    type: byId[e.source]?.type || null,
  }));
  const dups = draft.verdict?.sources ? duplicateSources(draft.verdict) : [];
  issues.forEach((i, index) => {
    if (i.severity !== 'error') return;
    const score = i.claim?.match(/^Expert score for (.+)$/);
    if (!score) {
      const editable = draft.verdict?.sources ? editableItem(draft.verdict, i.where) : null;
      const evidence = evidenceOf(i);
      const recommend = i.fix && editable && !i.secondCheck ? 'apply'
        : evidence.length && evidence.every((e) => e.stance === 'supports') ? 'tick'
          : 'check';
      items.push({
        kind: 'must', index, text: i.problem, where: i.where, link: null,
        section: editable ? sectionOf(editable.path) : null,
        evidence,
        recommend,
        ...(i.secondCheck ? { secondCheck: i.secondCheck } : {}),
        ...(editable ? { editable } : {}),
        ...(editable && i.fix ? { fix: { before: editable.text, after: i.fix.text, sources: i.fix.sources } } : {}),
        // The edit form starts from the suggested fix when there is one, so the editor only tweaks it.
        ...(editable ? { editStart: i.fix ? { ...editable, text: i.fix.text, sources: i.fix.sources, now: editable.text } : editable } : {}),
        ...(answeredByMerge(i, dups) ? { merge: dups } : {}),
      });
      return;
    }
    const link = i.problem.match(/https:\/\/\S+?(?=\s|$)/)?.[0] || null;
    const rating = ratingToCheck(draft, score[1], link, i.problem);
    items.push({
      kind: 'must',
      index,
      score: true,
      outlet: score[1],
      rating,
      text: rating
        ? `${score[1]}: check that the review gives it ${rating.text}. We use this score, but couldn’t read it from the page (star ratings are often pictures, and some sites show scores to members only).`
        : `${score[1]}: its review page couldn’t be checked. Open it and check that you can read the review.`,
      where: null,
      link,
    });
  });
  for (const i of issues.filter((x) => x.severity === 'warning' && x.autoFixed)) {
    items.push({
      kind: 'auto', where: i.where, section: sectionOf(itemPath(i.where)),
      text: i.problem.replace(/^Auto-fixed: /, ''), ...i.autoFixed,
      sourceNames: i.autoFixed.sources.map((id) => byId[id]?.outlet || id),
    });
  }
  for (const i of issues.filter((x) => x.severity === 'warning' && !x.autoFixed)) {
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

// The score an editor is asked to confirm for one outlet: the one the draft
// uses (from its sources), else the one named in the fact-check note.
export function ratingToCheck(draft, outlet, link, problem = '') {
  const experts = (draft.verdict?.sources || []).filter((x) => x.type === 'expert');
  const src = experts.find((x) => link && x.url === link) || experts.find((x) => x.outlet === outlet);
  let value = null;
  let scale = null;
  if (src?.score?.basis === 'published') ({ value, scale } = src.score);
  if (value == null) {
    const m = problem.match(/(?:published score of|Kept) (\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)/);
    if (m) [value, scale] = [Number(m[1]), Number(m[2])];
  }
  if (value == null) return null;
  const stars = scale === 5 ? ` (${value} out of 5 stars)` : '';
  return { value, scale, text: `${value}/${scale}${stars}`, short: `${value} / ${scale}` };
}

// For the list card: the ratings a pending draft asks the editor to confirm.
export function ratingChecksFor(draft) {
  if (draft.status !== 'pending') return [];
  return checklistFor(draft).filter((i) => i.rating).map((i) => ({ outlet: i.outlet, short: `${i.rating.value}/${i.rating.scale}` }));
}

// A copy of the verdict with one expert's score set to what the editor read
// on the review page. Found by its URL, else by outlet name.
export function withExpertScore(verdict, { url, outlet }, value, scale) {
  const experts = verdict.sources.filter((x) => x.type === 'expert');
  const target = experts.find((x) => url && x.url === url) || experts.find((x) => x.outlet === outlet);
  if (!target) throw new Error(`No expert source for ${outlet}`);
  return {
    ...verdict,
    sources: verdict.sources.map((x) => (x === target ? { ...x, score: { value, scale, basis: 'published', label: `Published score: ${value}/${scale}` } } : x)),
  };
}
