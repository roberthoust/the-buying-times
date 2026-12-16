// Editor actions on a draft. Used by the /admin API.
import { verdictProblems } from '../src/lib/verdictSchema.js';
import { gateFor } from './gate.js';
import { fetchOfficialImage } from './image.js';

const today = (now) => now.toISOString().slice(0, 10);

// "Can't check this score": the editor couldn't confirm an expert's score
// (the review is paywalled, or prints no score). The review stays in the
// source list, but its score is removed, so it no longer counts toward the
// verdict score or the number of scored expert reviews; the gate says so if
// that leaves fewer than needed. The fact-check error becomes a note.
export async function dropExpertScore(store, id, { url, outlet } = {}) {
  const draft = await store.getDraft(id);
  if (!draft) throw Object.assign(new Error('Draft not found'), { status: 404 });
  if (draft.status !== 'pending') throw Object.assign(new Error(`Draft is already ${draft.status}`), { status: 409 });
  const experts = draft.verdict.sources.filter((s) => s.type === 'expert');
  const target = experts.find((s) => url && s.url === url) || experts.find((s) => s.outlet === outlet);
  if (!target) throw Object.assign(new Error(`No expert review from ${outlet}`), { status: 400 });
  const { score: old, ...rest } = target;
  const verdict = { ...draft.verdict, sources: draft.verdict.sources.map((s) => (s === target ? rest : s)) };
  const claim = `Expert score for ${target.outlet}`;
  const issues = (draft.factCheck?.issues || []).filter((i) => i.claim !== claim);
  issues.push({ severity: 'warning', claim, where: null, problem: 'Score not shown: the editor couldn’t check it on the review page, so it no longer counts toward the verdict score.' });
  // The number may still be quoted in the text.
  if (old?.basis === 'published') {
    const n = String(old.value);
    const text = JSON.stringify({ ...verdict, sources: undefined });
    if (new RegExp(`(^|[^\\d.])${n.replace('.', '\\.')}\\s*(/|out of)\\s*${old.scale}`).test(text)) {
      issues.push({ severity: 'warning', claim: `Text mentions ${target.outlet}’s score`, where: null, problem: `The text still mentions ${n}/${old.scale}. Remove it in “Edit the text”.` });
    }
  }
  const factCheck = { ...draft.factCheck, issues };
  const problems = verdictProblems(verdict);
  const scoreChecks = (draft.scoreChecks || []).map((c) => (c.url === target.url ? { ...c, status: 'excluded', note: 'The editor couldn’t check this score; it is not shown.' } : c));
  const updated = { ...draft, verdict, factCheck, problems, scoreChecks, gate: gateFor(verdict, { problems, factCheck }), editedAt: new Date().toISOString() };
  await store.saveDraft(updated);
  return updated;
}

// Save the editor's changes to the verdict text. Re-checks the format and the
// gate; the fact-check result stays as it was, so the editor still sees it.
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

// The editor pastes the link of the manufacturer's official product image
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

// Publish a draft. Blocked unless the gate is met. Fact-check errors only
// block until the editor confirms they checked and fixed each one.
export async function approveDraft(store, id, { confirmFactCheck = false, useImage = false, now = new Date() } = {}) {
  const draft = await store.getDraft(id);
  if (!draft) throw Object.assign(new Error('Draft not found'), { status: 404 });
  if (draft.status !== 'pending') throw Object.assign(new Error(`Draft is already ${draft.status}`), { status: 409 });

  const problems = verdictProblems(draft.verdict);
  const factCheck = confirmFactCheck ? { issues: [] } : draft.factCheck;
  const gate = gateFor(draft.verdict, { problems, factCheck });
  if (!gate.ready) throw Object.assign(new Error(`Not ready to publish: ${gate.reasons.join(' ')}`), { status: 422, gate });

  const existing = await store.getPublished(draft.verdict.slug);
  const verdict = { ...draft.verdict, published: existing?.published || today(now), updated: today(now) };
  // The editor's own first-hand notes are never written by the pipeline, so a
  // rebuilt verdict keeps the ones already on the site (and the photo credit,
  // unless a new photo replaces it below).
  if (existing?.editorNotes && !verdict.editorNotes) verdict.editorNotes = existing.editorNotes;
  if (existing?.imageCredit && !verdict.imageCredit) verdict.imageCredit = existing.imageCredit;

  // A verdict needs a photo: the site's existing one, or the official image the editor accepted.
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
  return approved;
}

export async function rejectDraft(store, id, { reason = '', now = new Date() } = {}) {
  const draft = await store.getDraft(id);
  if (!draft) throw Object.assign(new Error('Draft not found'), { status: 404 });
  if (draft.status !== 'pending') throw Object.assign(new Error(`Draft is already ${draft.status}`), { status: 409 });
  const rejected = { ...draft, status: 'rejected', rejectedAt: now.toISOString(), rejectReason: String(reason).slice(0, 500) };
  await store.saveDraft(rejected);
  return rejected;
}
