// Review actions on a draft. Used by the /admin API.
import { checkNotOnHold } from './hold.js';
import { verdictProblems } from '../src/lib/verdictSchema.js';
import { gateFor } from './gate.js';
import { fetchOfficialImage, processImage } from './image.js';
import { EDITOR_SCALE } from './sources.js';
import { answeredByMerge, duplicateSources, itemPath, mergeDuplicateSources, withItem } from '../src/lib/fixes.js';

const stamp = (d) => d.toISOString().replace(/[-:T]/g, '').slice(0, 12);

// "Edit the live page": copies what is live now into a new pending draft, so
// it can be fixed with the same buttons as any draft. Approving it
// updates the live page (same slug; the publish date, first-hand notes and
// photo stay). One open edit per product: asking again returns it.
export async function editLive(store, id, { now = new Date() } = {}) {
  const source = await store.getDraft(id);
  if (!source) throw Object.assign(new Error('Draft not found'), { status: 404 });
  if (source.status !== 'approved') throw Object.assign(new Error('Only a published verdict can be edited this way.'), { status: 409 });
  const slug = source.verdict.slug;
  const open = (await store.listDrafts()).find((d) => d.status === 'pending' && d.verdict?.slug === slug && d.editOf);
  if (open) return open;
  const verdict = structuredClone((await store.getPublished(slug)) || source.verdict);
  const problems = verdictProblems(verdict);
  const factCheck = { issues: [] };
  const draft = {
    id: `${slug}-edit-${stamp(now)}`,
    status: 'pending',
    createdAt: now.toISOString(),
    model: 'Copied from the live page',
    product: source.product,
    verdict,
    gate: gateFor(verdict, { problems, factCheck }),
    problems,
    factCheck,
    scoreChecks: source.scoreChecks || [],
    hasLocalImage: true,
    editOf: source.id,
    notes: ['Copied from the live page so an editor can fix it. Publishing updates the live page.'],
    cost: { totalUsd: 0, entries: [] },
  };
  await store.saveDraft(draft);
  return draft;
}

// "Edit" on any sentence or spec row of a pending draft (not tied to a check item).
export async function editItem(store, id, { path, text, sources } = {}) {
  const draft = await store.getDraft(id);
  if (!draft) throw Object.assign(new Error('Draft not found'), { status: 404 });
  if (draft.status !== 'pending') throw Object.assign(new Error(`Draft is already ${draft.status}`), { status: 409 });
  if (typeof path !== 'string' || itemPath(path) !== path) throw Object.assign(new Error('That part of the page can’t be edited here.'), { status: 400 });
  let verdict;
  try {
    verdict = withItem(draft.verdict, path, { text, sources });
  } catch (err) {
    throw Object.assign(err, { status: 400 });
  }
  const problems = verdictProblems(verdict);
  const updated = { ...draft, verdict, problems, gate: gateFor(verdict, { problems, factCheck: draft.factCheck }), editedAt: new Date().toISOString() };
  await store.saveDraft(updated);
  return updated;
}

const note = (claim, problem) => ({ severity: 'warning', claim, where: null, problem });

// Safe, mechanical fixes made without asking: one page listed as both a
// review and a spec source (the opinions are pointed at the review). Never
// changes a score or what a sentence says. Each one is left as a note.
export function autoFix(verdict, factCheck = { issues: [] }) {
  const dups = duplicateSources(verdict);
  if (!dups.length) return { verdict, issues: factCheck.issues || [] };
  const merged = mergeDuplicateSources(verdict);
  const issues = (factCheck.issues || []).map((i) => (i.severity === 'error' && answeredByMerge(i, dups) ? note(i.claim, `Auto-fixed: ${i.problem}`) : i));
  return { verdict: merged.verdict, issues: [...issues, ...merged.changes.map((c) => note('Sources', `Auto-fixed: ${c}`))] };
}

async function pendingDraft(store, id) {
  const draft = await store.getDraft(id);
  if (!draft) throw Object.assign(new Error('Draft not found'), { status: 404 });
  if (draft.status !== 'pending') throw Object.assign(new Error(`Draft is already ${draft.status}`), { status: 409 });
  return draft;
}

async function saveChecked(store, draft, verdict, issues) {
  const factCheck = { ...draft.factCheck, issues };
  const problems = verdictProblems(verdict);
  const updated = { ...draft, verdict, factCheck, problems, gate: gateFor(verdict, { problems, factCheck }), editedAt: new Date().toISOString() };
  await store.saveDraft(updated);
  return updated;
}

// "Fix duplicate source": the same merge for drafts made before autoFix.
export async function mergeSources(store, id) {
  const draft = await pendingDraft(store, id);
  const { verdict, issues } = autoFix(draft.verdict, draft.factCheck);
  if (verdict === draft.verdict) throw Object.assign(new Error('No source is listed twice.'), { status: 400 });
  return saveChecked(store, draft, verdict, issues);
}

// Fixes one fact-check item from /admin: by editing that sentence
// (or spec row) and its sources, or by applying the fact-check's suggested
// fix. The item becomes a note saying what was done.
export async function fixItem(store, id, { index, text, sources, suggested = false } = {}) {
  const draft = await pendingDraft(store, id);
  const issues = [...(draft.factCheck?.issues || [])];
  const issue = issues[index];
  if (!issue || issue.severity !== 'error') throw Object.assign(new Error('That check item is no longer open. Reload the page.'), { status: 409 });
  const path = itemPath(issue.where);
  if (!path) throw Object.assign(new Error('This item doesn’t point at one sentence, so it can’t be edited here.'), { status: 400 });
  const change = suggested ? issue.fix : { text, sources };
  if (!change) throw Object.assign(new Error('There is no suggested fix for this item.'), { status: 400 });
  let verdict;
  try {
    verdict = withItem(draft.verdict, path, change);
  } catch (err) {
    throw Object.assign(err, { status: 400 });
  }
  issues[index] = note(issue.claim, `${suggested ? 'Suggested fix applied' : 'Edited by the editor'} (${path}): ${issue.problem}`);
  return saveChecked(store, draft, verdict, issues);
}

// "Re-check this draft": marks it; the fact-check runs again locally
// (pipeline/recheck.js), because that's where the API keys live.
export async function requestRecheck(store, id, { now = new Date() } = {}) {
  const draft = await pendingDraft(store, id);
  if (draft.recheckRequestedAt) return draft;
  const updated = { ...draft, recheckRequestedAt: now.toISOString() };
  await store.saveDraft(updated);
  return updated;
}

// Applies the choices made on the draft page together:
//   { index, choice: 'keep' }                   -> the item is fine as it is (a score: it matches the review)
//   { index, choice: 'fix' }                    -> use the suggested fix
//   { index, choice: 'remove' }                 -> take that line off the page
//   { index, choice: 'wording', recommendation }-> a score: use the review's wording instead
//   { index, choice: 'drop' }                   -> a score: don't use it
export async function decideItems(store, id, decisions = []) {
  if (!Array.isArray(decisions) || !decisions.length) throw Object.assign(new Error('Nothing to apply.'), { status: 400 });
  const draft = await pendingDraft(store, id);
  const issues = draft.factCheck?.issues || [];
  // Scores go through dropExpertScore, which saves on its own; do those last.
  const scoreDrops = [];
  let verdict = draft.verdict;
  const next = [...issues];
  const removals = [];
  for (const d of decisions) {
    const issue = issues[d.index];
    if (!issue || issue.severity !== 'error') throw Object.assign(new Error('A choice points at an item that is no longer open. Reload the page.'), { status: 409 });
    const score = issue.claim?.match(/^Expert score for (.+)$/);
    if (d.choice === 'keep') {
      next[d.index] = note(issue.claim, `${score ? 'Confirmed' : 'Kept'} by the editor: ${issue.problem}`);
    } else if (d.choice === 'fix') {
      const path = itemPath(issue.where);
      if (!path || !issue.fix) throw Object.assign(new Error('There is no suggested fix for this item.'), { status: 400 });
      try {
        verdict = withItem(verdict, path, issue.fix);
      } catch (err) {
        throw Object.assign(err, { status: 400 });
      }
      next[d.index] = note(issue.claim, `Suggested fix applied (${path}): ${issue.problem}`);
    } else if (d.choice === 'remove') {
      const path = itemPath(issue.where);
      if (!path) throw Object.assign(new Error('This item isn’t one line, so it can’t be removed.'), { status: 400 });
      removals.push({ path, n: Number(path.match(/\[(\d+)\]$/)[1]) });
      next[d.index] = note(issue.claim, `Removed by the editor (${path}): ${issue.problem}`);
    } else if ((d.choice === 'wording' || d.choice === 'drop') && score) {
      scoreDrops.push({ outlet: score[1], recommendation: d.choice === 'wording' ? d.recommendation || 'recommends' : null });
    } else {
      throw Object.assign(new Error(`Unknown choice: ${d.choice}`), { status: 400 });
    }
  }
  if (removals.length) {
    verdict = structuredClone(verdict);
    const seen = new Set();
    for (const { path, n } of removals.sort((a, b) => b.n - a.n)) {
      if (seen.has(path)) continue;
      seen.add(path);
      path.replace(/\[\d+\]$/, '').split('.').reduce((o, k) => o?.[k], verdict)?.splice(n, 1);
    }
  }
  let updated = await saveChecked(store, draft, verdict, next);
  for (const s of scoreDrops) updated = await dropExpertScore(store, id, s);
  return updated;
}

const today = (now) => now.toISOString().slice(0, 10);

// "Can't check this score": an expert's score couldn't be confirmed
// (the review is paywalled, or prints no score). The review stays in the
// source list, but its score is removed, so it no longer counts toward the
// verdict score or the number of scored expert reviews; the gate says so if
// that leaves fewer than needed. The fact-check error becomes a note.
export async function dropExpertScore(store, id, { url, outlet, recommendation = null } = {}) {
  const draft = await store.getDraft(id);
  if (!draft) throw Object.assign(new Error('Draft not found'), { status: 404 });
  if (draft.status !== 'pending') throw Object.assign(new Error(`Draft is already ${draft.status}`), { status: 409 });
  const experts = draft.verdict.sources.filter((s) => s.type === 'expert');
  const target = experts.find((s) => url && s.url === url) || experts.find((s) => s.outlet === outlet);
  if (!target) throw Object.assign(new Error(`No expert review from ${outlet}`), { status: 400 });
  const { score: old, ...rest } = target;
  // With a recommendation, the score is read from the review's wording instead
  // (an "editor reading", as for outlets that print no score).
  if (recommendation && !EDITOR_SCALE[recommendation]) throw Object.assign(new Error('Pick how the review sounds.'), { status: 400 });
  const replaced = recommendation ? { ...rest, score: { value: EDITOR_SCALE[recommendation].value, scale: 10, basis: 'editor', label: `Editor reading of the review: ${EDITOR_SCALE[recommendation].label}` } } : rest;
  const verdict = { ...draft.verdict, sources: draft.verdict.sources.map((s) => (s === target ? replaced : s)) };
  const claim = `Expert score for ${target.outlet}`;
  const issues = (draft.factCheck?.issues || []).filter((i) => i.claim !== claim);
  issues.push({ severity: 'warning', claim, where: null, problem: recommendation
    ? `Printed score not used: the editor read the review’s wording instead (${EDITOR_SCALE[recommendation].label}).`
    : 'Score not shown: the editor couldn’t check it on the review page, so it no longer counts toward the verdict score.' });
  // The number may still be quoted in the text.
  if (old?.basis === 'published') {
    const n = String(old.value);
    const text = JSON.stringify({ ...verdict, sources: undefined });
    if (new RegExp(`(^|[^\\d.])${n.replace('.', '\\.')}\\s*(/|out of)\\s*${old.scale}`).test(text)) {
      issues.push({ severity: 'warning', claim: `Text mentions ${target.outlet}’s score`, where: null, problem: `The text still mentions ${n}/${old.scale}. Remove it with More tools → Change a sentence.` });
    }
  }
  const factCheck = { ...draft.factCheck, issues };
  const problems = verdictProblems(verdict);
  const scoreChecks = (draft.scoreChecks || []).map((c) => (c.url === target.url ? { ...c, status: 'excluded', note: 'The editor couldn’t check this score; it is not shown.' } : c));
  const updated = { ...draft, verdict, factCheck, problems, scoreChecks, gate: gateFor(verdict, { problems, factCheck }), editedAt: new Date().toISOString() };
  await store.saveDraft(updated);
  return updated;
}

// Save changes to the verdict text. Re-checks the format and the
// gate; the fact-check result stays as it was, so it still shows in /admin.
export async function editDraft(store, id, verdict) {
  if (!verdict || typeof verdict !== 'object' || Array.isArray(verdict)) throw Object.assign(new Error('verdict must be an object'), { status: 400 });
  const draft = await store.getDraft(id);
  if (!draft) throw Object.assign(new Error('Draft not found'), { status: 404 });
  if (draft.status !== 'pending') throw Object.assign(new Error(`Draft is already ${draft.status}`), { status: 409 });
  if (verdict.slug !== draft.verdict.slug) throw Object.assign(new Error('The slug cannot change'), { status: 400 });
  const problems = verdictProblems(verdict);
  const updated = { ...draft, verdict, problems, gate: gateFor(verdict, { problems, factCheck: draft.factCheck }), editedAt: new Date().toISOString() };
  await store.saveDraft(updated);
  return updated;
}

// Takes a pasted link to the manufacturer's official product image
// (for when the pipeline found none, or found the wrong one). It goes through
// the same checks as the pipeline's own photo: public https host, robots.txt,
// a real JPEG or PNG of a sensible size, shrunk to web size. It becomes the
// draft's photo candidate; "Use this photo" on approve still decides.
export async function setDraftPhoto(store, id, imageUrl, { pageUrl = null, fetchImpl = fetch, now = new Date() } = {}) {
  if (typeof imageUrl !== 'string' || !imageUrl.trim()) throw Object.assign(new Error('Paste the link of the image.'), { status: 400 });
  const draft = await store.getDraft(id);
  if (!draft) throw Object.assign(new Error('Draft not found'), { status: 404 });
  if (draft.status !== 'pending') throw Object.assign(new Error(`Draft is already ${draft.status}`), { status: 409 });
  const page = typeof pageUrl === 'string' && /^https:\/\//.test(pageUrl.trim()) ? pageUrl.trim() : null;
  const { image, reason } = await fetchOfficialImage({ imageUrl: imageUrl.trim(), pageUrl: page }, { fetchImpl, brand: draft.verdict.brand });
  if (!image) throw Object.assign(new Error(reason), { status: 422 });
  const saved = await store.saveDraft({ ...draft, imageCandidate: { ...image, addedBy: 'editor' }, photoSetAt: now.toISOString() });
  return saved;
}

// An uploaded photo file (sent as base64). Same
// checks as a link: a real JPEG, PNG or WebP, at least 800px on its long side.
export async function setDraftPhotoUpload(store, id, base64, { pageUrl = null, now = new Date() } = {}) {
  if (typeof base64 !== 'string' || !base64) throw Object.assign(new Error('Choose a photo file first.'), { status: 400 });
  const bytes = Buffer.from(base64.replace(/^data:[^,]*,/, ''), 'base64');
  const draft = await store.getDraft(id);
  if (!draft) throw Object.assign(new Error('Draft not found'), { status: 404 });
  if (draft.status !== 'pending') throw Object.assign(new Error(`Draft is already ${draft.status}`), { status: 409 });
  const page = typeof pageUrl === 'string' && /^https:\/\//.test(pageUrl.trim()) ? pageUrl.trim() : null;
  const { image, reason } = await processImage(bytes, { pageUrl: page, brand: draft.verdict.brand });
  if (!image) throw Object.assign(new Error(reason), { status: 422 });
  return store.saveDraft({ ...draft, imageCandidate: { ...image, addedBy: 'editor' }, photoSetAt: now.toISOString() });
}

// Publish a draft. Blocked unless the gate is met. Fact-check errors only
// block until each one is confirmed as checked and fixed.
export async function approveDraft(store, id, { confirmFactCheck = false, useImage = false, now = new Date() } = {}) {
  const draft = await store.getDraft(id);
  if (!draft) throw Object.assign(new Error('Draft not found'), { status: 404 });
  if (draft.status !== 'pending') throw Object.assign(new Error(`Draft is already ${draft.status}`), { status: 409 });

  checkNotOnHold(draft);

  const problems = verdictProblems(draft.verdict);
  const factCheck = confirmFactCheck ? { issues: [] } : draft.factCheck;
  const gate = gateFor(draft.verdict, { problems, factCheck });
  if (!gate.ready) throw Object.assign(new Error(`Not ready to publish: ${gate.reasons.join(' ')}`), { status: 422, gate });

  const existing = await store.getPublished(draft.verdict.slug);
  const verdict = { ...draft.verdict, published: existing?.published || today(now), updated: today(now) };
  // First-hand notes are never written by the pipeline, so a
  // rebuilt verdict keeps the ones already on the site (and the photo credit,
  // unless a new photo replaces it below).
  if (existing?.editorNotes && !verdict.editorNotes) verdict.editorNotes = existing.editorNotes;
  if (existing?.imageCredit && !verdict.imageCredit) verdict.imageCredit = existing.imageCredit;

  // Pages approved but not live yet were written from the version this replaces.
  const waitingPages = existing && store.pagesBrokenBy ? (await store.pagesBrokenBy(verdict)).waiting : [];
  if (waitingPages.length) {
    throw Object.assign(new Error(`Approved pages that use the current version of this verdict are still waiting to go live (${waitingPages.map((p) => p.slug).join(', ')}). Put those live first, then approve this.`), { status: 409 });
  }

  // A verdict needs a photo: the site's existing one, or the accepted official image.
  const photo = useImage && draft.imageCandidate ? await store.getDraftImage(id) : null;
  if (useImage && !photo) throw Object.assign(new Error('The suggested photo could not be loaded.'), { status: 422 });
  if (!photo && !draft.hasLocalImage && !existing) {
    throw Object.assign(new Error('No product photo yet: tick "Use this photo" or add cover.jpg for this product first.'), { status: 422 });
  }
  if (photo) {
    await store.publishImage(verdict.slug, photo); // before the verdict, so the page never shows a broken image
    verdict.imageCredit = draft.imageCandidate.credit;
  }
  const result = await store.publishVerdict(verdict);
  // Save the gate as it was when approved (fact-check errors confirmed), so
  // /admin doesn't keep showing the pre-approval "not publishable" state.
  const approved = { ...draft, verdict, gate, status: 'approved', approvedAt: now.toISOString(), factCheckConfirmed: confirmFactCheck, imageUsed: Boolean(photo), publishedTo: result.where };
  await store.saveDraft(approved);
  // An edit of a live page replaces the draft it was copied from in the Live tab.
  if (draft.editOf) {
    const original = await store.getDraft(draft.editOf);
    if (original) await store.saveDraft({ ...original, supersededBy: id });
  }
  return approved;
}

export async function rejectDraft(store, id, { reason = '', now = new Date() } = {}) {
  const draft = await store.getDraft(id);
  if (!draft) throw Object.assign(new Error('Draft not found'), { status: 404 });
  if (!['pending', 'stopped'].includes(draft.status)) throw Object.assign(new Error(`Draft is already ${draft.status}`), { status: 409 });
  const rejected = { ...draft, status: 'rejected', rejectedAt: now.toISOString(), rejectReason: String(reason).slice(0, 500) };
  await store.saveDraft(rejected);
  return rejected;
}
