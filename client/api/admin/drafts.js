// /api/admin/drafts (editor only)
//   GET                 -> list of drafts (summary)
//   GET  ?id=<id>       -> one full draft
//   GET  ?id=<id>&image=1 -> the draft's suggested product photo (JPEG)
//   POST { id, action: "approve", confirmFactCheck, useImage } -> publish (gate enforced)
//   POST { id, action: "reject", reason }
//   POST { id, action: "hold", reason }   -> can't be approved, and put-live skips it, until released
//   POST { id, action: "release" }        -> end the hold
//   POST { id, action: "edit", verdict }            -> save editor changes
//   POST { id, action: "editLive" }    -> copy a published verdict into a new pending draft (returns it)
//   POST { id, action: "editItem", path, text, sources } -> change one sentence or spec row
//   POST { id, action: "photoUpload", data, pageUrl } -> use an uploaded photo file (base64)
//   POST { id, action: "fixItem", index, text, sources, suggested } -> fix one fact-check item (edit it, or apply its suggested fix)
//   POST { id, action: "mergeSources" }  -> one page listed as review and spec source: point everything at the review
//   POST { id, action: "dropScore", url, outlet } -> that expert's score couldn't be checked: don't show or count it
//   POST { id, action: "photo", imageUrl, pageUrl } -> use this official image as the draft's photo
//   POST { id, action: "decide", decisions: [{ index, choice, recommendation }] } -> apply the choices made on the draft page
//   POST { id, action: "recheck" } -> ask for the fact-check and auto-fixes to run again (locally)
import { isAdmin } from '../../pipeline/auth.js';
import { approveDraft, dropExpertScore, editDraft, editItem, editLive, fixItem, mergeSources, rejectDraft, requestRecheck, setDraftPhoto, setDraftPhotoUpload, decideItems } from '../../pipeline/review.js';
import { putOnHold, releaseHold } from '../../pipeline/hold.js';
import { createStore } from '../../pipeline/store.js';
import { ratingChecksFor } from '../../src/pages/admin/status.js';

const summary = (d) => ({
  id: d.id,
  status: d.status,
  createdAt: d.createdAt,
  productName: d.verdict.productName,
  slug: d.verdict.slug,
  gate: d.gate,
  factCheckErrors: (d.factCheck?.issues || []).filter((i) => i.severity === 'error').length,
  ratingChecks: ratingChecksFor(d),
  costUsd: d.cost?.totalUsd ?? null,
  // For the cards in /admin.
  brand: d.verdict.brand,
  headline: d.verdict.headline || null,
  image: d.verdict.image || null,
  hasImageCandidate: Boolean(d.imageCandidate),
  hasLocalImage: Boolean(d.hasLocalImage),
  photoSetAt: d.photoSetAt || null,
  approvedAt: d.approvedAt || null,
  supersededBy: d.supersededBy || null,
  editOf: d.editOf || null,
  hold: d.hold || null,
  recheckRequestedAt: d.recheckRequestedAt || null,
  stoppedReason: d.stoppedReason || null,
  stoppedAt: d.stoppedAt || null,
  product: d.product ? { name: d.product.name, asin: d.product.asin } : null,
});

// The fact-check's reading material stays in the draft file, not in /admin.
const forAdmin = (d) => {
  const { evidence, ...rest } = d;
  return { ...rest, hasEvidence: Boolean(evidence) };
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!isAdmin(req)) return res.status(401).json({ error: 'Please sign in.' });

  try {
    const store = createStore();
    if (req.method === 'GET') {
      if (req.query?.id && req.query?.image) {
        const bytes = await store.getDraftImage(String(req.query.id));
        if (!bytes) return res.status(404).json({ error: 'No photo for this draft' });
        res.setHeader('Content-Type', 'image/jpeg');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        return res.status(200).send(bytes);
      }
      if (req.query?.id) {
        const draft = await store.getDraft(String(req.query.id));
        if (!draft) return res.status(404).json({ error: 'Draft not found' });
        // Live pages that cite the version this draft would replace.
        const breaks = draft.status === 'pending' ? (await store.pagesBrokenBy(draft.verdict)).live : [];
        return res.status(200).json({ ...forAdmin(draft), breaks });
      }
      const [drafts, linkReport] = await Promise.all([store.listDrafts(), store.getReport()]);
      return res.status(200).json({ store: store.kind, drafts: drafts.map(summary), linkReport });
    }

    if (req.method === 'POST') {
      const { id, action } = req.body || {};
      if (typeof id !== 'string') return res.status(400).json({ error: 'id is required' });
      let draft;
      if (action === 'approve') draft = await approveDraft(store, id, { confirmFactCheck: req.body.confirmFactCheck === true, useImage: req.body.useImage === true });
      else if (action === 'reject') draft = await rejectDraft(store, id, { reason: req.body.reason });
      else if (action === 'hold') draft = await putOnHold(store, 'verdict', id, { reason: req.body.reason });
      else if (action === 'release') draft = await releaseHold(store, 'verdict', id);
      else if (action === 'edit') draft = await editDraft(store, id, req.body.verdict);
      else if (action === 'editLive') draft = await editLive(store, id);
      else if (action === 'editItem') draft = await editItem(store, id, { path: req.body.path, text: req.body.text, sources: req.body.sources });
      else if (action === 'fixItem') draft = await fixItem(store, id, { index: req.body.index, text: req.body.text, sources: req.body.sources, suggested: req.body.suggested === true });
      else if (action === 'mergeSources') draft = await mergeSources(store, id);
      else if (action === 'dropScore') draft = await dropExpertScore(store, id, { url: req.body.url, outlet: req.body.outlet, recommendation: req.body.recommendation || null });
      else if (action === 'decide') draft = await decideItems(store, id, req.body.decisions);
      else if (action === 'recheck') draft = await requestRecheck(store, id);
      else if (action === 'photo') draft = await setDraftPhoto(store, id, req.body.imageUrl, { pageUrl: req.body.pageUrl });
      else if (action === 'photoUpload') draft = await setDraftPhotoUpload(store, id, req.body.data, { pageUrl: req.body.pageUrl });
      else return res.status(400).json({ error: 'action must be approve, reject, hold, release, edit, editLive, editItem, fixItem, mergeSources, dropScore, decide, recheck, photo or photoUpload' });
      return res.status(200).json(forAdmin(draft));
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, gate: err.gate });
  }
}
