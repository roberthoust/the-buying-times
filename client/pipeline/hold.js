// "On hold": a verdict or problems page that must not go live yet. The hold is
// saved on the draft in the drafts store, { reason, at }, so edits keep it and
// a newer draft of the same product isn't affected. While it is there the
// draft can't be approved, and if it was approved already the next put-live
// skips it (store.js). Releasing it makes it approvable again.
const KINDS = {
  verdict: { get: 'getDraft', save: 'saveDraft', slug: (d) => d.verdict.slug },
  problems: { get: 'getProblems', save: 'saveProblems', slug: (d) => d.problems.slug },
};
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };

export function checkNotOnHold(draft) {
  if (draft.hold) fail(409, `On hold: ${draft.hold.reason} Release the hold first.`);
}

export async function putOnHold(store, kind, id, { reason, now = new Date() } = {}) {
  const k = KINDS[kind];
  const draft = await store[k.get](id);
  if (!draft) fail(404, 'Draft not found');
  const why = typeof reason === 'string' ? reason.trim().slice(0, 500) : '';
  if (!why) fail(400, 'Say why it is on hold.');
  if (draft.status === 'approved') {
    const waiting = !draft.supersededBy && (await store.listOutbox()).some((i) => i.kind === kind && i.slug === k.slug(draft));
    if (!waiting) fail(409, 'This is already live, so it can’t be put on hold.');
  } else if (draft.status !== 'pending') fail(409, `Draft is already ${draft.status}`);
  const updated = { ...draft, hold: { reason: /[.!?]$/.test(why) ? why : `${why}.`, at: now.toISOString() } };
  await store[k.save](updated);
  return updated;
}

export async function releaseHold(store, kind, id) {
  const k = KINDS[kind];
  const draft = await store[k.get](id);
  if (!draft) fail(404, 'Draft not found');
  if (!draft.hold) fail(409, 'This isn’t on hold.');
  const { hold: _released, ...updated } = draft;
  await store[k.save](updated);
  return updated;
}
