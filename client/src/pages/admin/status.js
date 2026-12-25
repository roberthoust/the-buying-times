// Plain-English status for /admin. Pure functions, so they are tested in
// tests/admin.test.js and shared by the list and the draft page.
import { answeredByMerge, duplicateSources, editableItem, itemPath, sectionOf } from '../../lib/fixes.js';

// Which tab a draft belongs in.
export function bucketOf(draft) {
  if (draft.status === 'approved') return draft.supersededBy ? 'replaced' : 'live';
  if (draft.status === 'rejected') return 'rejected';
  if (draft.status === 'stopped') return 'stopped';
  return 'review';
}

export const BUCKETS = [
  { key: 'review', label: 'Ready for you' },
  { key: 'live', label: 'Live on the site' },
  { key: 'stopped', label: 'Stopped' },
  { key: 'queue', label: 'Research queue' },
  { key: 'comparisons', label: 'Comparisons' },
  { key: 'problems', label: 'Problem pages' },
  { key: 'bestuses', label: 'Best-for pages' },
];

// One line under a draft's name: what it rests on.
export function basisLine(gate) {
  if (!gate) return '';
  const experts = `${gate.expertCount} expert ${gate.expertCount === 1 ? 'review' : 'reviews'}`;
  const owners = `${gate.ownerCount} owner ${gate.ownerCount === 1 ? 'opinion' : 'opinions'}`;
  return `Based on ${experts} and ${owners}`;
}

// Approved files waiting for the next put-live, as "verdict:<slug>" keys.
export const waitingKeys = (waiting = []) => new Set((waiting || []).map((w) => `${w.kind}:${w.slug}`));

const KIND_WORDS = { verdict: ['verdict', 'verdicts'], photo: ['photo', 'photos'], comparison: ['comparison', 'comparisons'], problems: ['problems page', 'problems pages'], usefit: ['best-for ranking', 'best-for rankings'] };
// "2 verdicts and 1 photo"
export function putLiveSummary(waiting = []) {
  const counts = {};
  for (const w of waiting) counts[w.kind] = (counts[w.kind] || 0) + 1;
  const parts = Object.entries(counts).map(([k, n]) => `${n} ${(KIND_WORDS[k] || [k, `${k}s`])[n === 1 ? 0 : 1]}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0] || 'Nothing';
}

// The daily put-live cron runs at 13:00 UTC (Vercel may start it up to 59 minutes late), shown in the browser's local time.
export const putLiveTime = (zone) => new Date(Date.UTC(2026, 0, 15, 13)).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', ...(zone ? { timeZone: zone } : {}) });

export const WAITING_TEXT = 'Approved, goes live at the next update';
export const HELD_TEXT = 'Approved, on hold: pages that use it need rewriting first';

// How to rewrite a page that cites the old version of a verdict.
const REWRITE = {
  comparison: (slug) => `npm run compare -- ${slug.replace('-vs-', ' ')}`,
  problems: (slug) => `npm run problems -- ${slug}`,
  usefit: (slug) => `npm run best-uses -- ${slug}`,
};
// "comparison a-vs-b" and the command that writes it again.
export const brokenPage = ({ kind, slug }) => ({ label: `${(KIND_WORDS[kind] || [kind])[0]} ${slug}`, command: REWRITE[kind]?.(slug) || '' });

// The single status badge on a card or draft page. `waiting`: approved but
// not on the site until the next put-live.
export function statusBadge(draft, { waiting = false, held = false } = {}) {
  if (draft.hold && !draft.supersededBy && ['pending', 'approved'].includes(draft.status)) return { text: 'On hold', tone: 'blocked' };
  if (draft.status === 'approved' && held && !draft.supersededBy) return { text: HELD_TEXT, tone: 'blocked' };
  if (draft.status === 'approved') return draft.supersededBy || !waiting ? { text: 'Live', tone: 'live' } : { text: WAITING_TEXT, tone: 'check' };
  if (draft.status === 'rejected') return { text: 'Rejected', tone: 'muted' };
  if (draft.status === 'stopped') return { text: 'Stopped', tone: 'blocked' };
  const gate = draft.gate || {};
  const blockers = (gate.reasons || []).filter((r) => !/fact-check error/i.test(r));
  if (blockers.length) return { text: 'Can’t publish yet', tone: 'blocked' };
  if (draft.factCheckErrors > 0 || (gate.reasons || []).some((r) => /fact-check error/i.test(r))) {
    return { text: 'Needs your decision', tone: 'check' };
  }
  // A page can't go live without a photo (cards don't know about one added in /admin until it's saved).
  if (draft.status === 'pending' && !draft.imageCandidate && !draft.hasImageCandidate && !draft.hasLocalImage) return { text: 'Needs a photo', tone: 'check' };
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

// What to look at before approving, in plain words.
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
  // What each source says on the point, so there's no need to open every link.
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
        // The edit form starts from the suggested fix when there is one, so it only needs a tweak.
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
  for (const i of issues.filter((x) => x.severity === 'warning' && !x.autoFixed && !x.removed)) {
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

// The score to confirm for one outlet: the one the draft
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

// For the list card: the ratings to confirm on a pending draft.
export function ratingChecksFor(draft) {
  if (draft.status !== 'pending') return [];
  return checklistFor(draft).filter((i) => i.rating).map((i) => ({ outlet: i.outlet, short: `${i.rating.value}/${i.rating.scale}` }));
}

// A copy of the verdict with one expert's score set to the one read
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

// ---------------------------------------------------------------------------
// The draft page as a short to-do list: only real decisions, each with a
// recommended choice and a one-line reason. Everything the checks already
// handled is summed up in one line.

const firstSentence = (t = '') => (String(t).match(/^.*?[.!?](\s|$)/)?.[0] || String(t)).trim();

export function tasksFor(draft) {
  const items = checklistFor(draft);
  const v = draft.verdict || {};
  const issues = draft.factCheck?.issues || [];
  const blockers = items.filter((i) => i.kind === 'blocker').map((i) => i.text);
  const tasks = [];

  const openScores = items.filter((i) => i.kind === 'must' && i.score).map((i) => i.outlet);
  const confirmedScores = (v.sources || []).filter((s) => s.type === 'expert' && s.score && !openScores.includes(s.outlet)).length;

  for (const i of items.filter((x) => x.kind === 'must')) {
    if (i.score) {
      const enough = confirmedScores >= 3;
      tasks.push({
        key: `score-${i.index}`, kind: 'score', index: i.index, outlet: i.outlet, link: i.link,
        title: i.rating ? `${i.outlet} gave it ${i.rating.text}?` : `${i.outlet}’s score`,
        reason: i.rating ? 'We couldn’t read this score on the review page ourselves.' : 'We couldn’t open this review page.',
        options: [
          ...(i.rating ? [{ value: 'keep', label: `Keep ${i.rating.short}` }] : []),
          { value: 'wording', label: 'Use how the review sounds instead', needsReading: true },
          { value: 'drop', label: 'Don’t use this score' },
        ],
        recommended: enough ? 'drop' : (i.rating ? 'keep' : 'drop'),
        recommendReason: enough
          ? `The verdict already has ${confirmedScores} confirmed scores, so it doesn’t need one we can’t confirm.`
          : i.rating
            ? `Without it there would be fewer than 3 scores. It comes from the review page’s data; keep it unless the review shows something else.`
            : 'It can’t be confirmed. Fewer than 3 scores may be left, so the draft may not publish.',
        why: i.text,
      });
      continue;
    }
    const issue = issues[i.index] || {};
    const options = [];
    if (i.fix) options.push({ value: 'fix', label: 'Use the fixed sentence', detail: i.fix.after });
    if (i.editable) options.push({ value: 'remove', label: 'Remove this line' });
    options.push({ value: 'keep', label: 'Keep it as it is' });
    const supported = i.evidence?.length && i.evidence.every((e) => e.stance === 'supports');
    const recommended = i.fix && !i.secondCheck ? 'fix' : supported ? 'keep' : i.editable ? 'remove' : 'keep';
    tasks.push({
      key: `line-${i.index}`, kind: 'line', index: i.index,
      title: i.section ? `“${i.section}” line` : 'A part of the page',
      sentence: i.editable?.text || issue.claim || null,
      reason: firstSentence(i.text),
      options, recommended,
      recommendReason: recommended === 'fix' ? 'The fixed sentence says only what the sources support.'
        : recommended === 'keep' ? (supported ? 'Every source cited supports it.' : 'This part can’t be removed; keep it, or re-check the draft.')
          : 'No readable source confirms it, so it’s safer off the page.',
      why: i.text, evidence: i.evidence || [],
    });
  }

  const photo = draft.imageCandidate
    ? { kind: 'choose', credit: draft.imageCandidate.credit, fromEditor: draft.imageCandidate.addedBy === 'editor' }
    : draft.hasLocalImage || draft.status === 'approved' ? { kind: 'existing' } : { kind: 'missing' };

  const auto = items.filter((i) => i.kind === 'auto');
  const removed = issues.filter((i) => i.removed).map((i) => ({ section: i.removed.section, label: i.removed.label, before: i.removed.before, why: i.problem.replace(/^Removed: couldn’t confirm: /, '') }));
  const notes = [...(draft.notes || []), ...items.filter((i) => i.kind === 'fyi' && !/^No new photo/.test(i.text)).map((i) => i.text)];
  const publish = blockers.length
    ? { recommend: 'reject', reason: blockers[0] }
    : photo.kind === 'missing'
      ? { recommend: 'photo', reason: 'Add a product photo first.' }
      : { recommend: 'publish', reason: tasks.length ? 'Once you’ve made the choices above, it’s ready.' : 'Everything was checked automatically.' };
  return { blockers, tasks, photo, handled: { auto, removed, notes, count: auto.length + removed.length + notes.length }, publish };
}
