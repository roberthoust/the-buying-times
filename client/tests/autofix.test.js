// Approving a draft never requires reading a review: wording fixes a second check agrees
// with are applied, what can't be confirmed is removed (or the draft stops),
// and the draft page shows only real decisions. Also "Re-check this draft".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NotEnoughSources, runPipeline } from '../pipeline/run.js';
import { approveDraft, decideItems, requestRecheck } from '../pipeline/review.js';
import { processRechecks, recheckDraft } from '../pipeline/recheck.js';
import { fixCandidates } from '../pipeline/autofix.js';
import { BLOCKED_DOMAINS, PAYWALLED_SITES } from '../pipeline/config.js';
import { tasksFor } from '../src/pages/admin/status.js';
import { RESEARCH, fakeClaude, fakeFetch, fakeGemini, memoryStore } from './fakes.js';

process.env.YOUTUBE_API_KEY = 'test';
process.env.GEMINI_API_KEY = 'test';
delete process.env.BESTBUY_API_KEY;
delete process.env.YOUTUBE_CACHE_DIR;

const ownerIds = Array.from({ length: 12 }, (_, i) => `vid1-c${i}`).concat(Array.from({ length: 10 }, (_, i) => `vid2-c${i}`));
const now = new Date('2026-12-16T12:00:00Z');

const wording = {
  where: 'verdict.bestFor[0]', claim: 'Parties', severity: 'error', kind: 'wording',
  problem: 'Reviews A only says it is loud enough for a small room, not for parties.',
  evidence: [{ source: 'e1', stance: 'contradicts', says: 'Loud enough for a small room; distorts at full volume.' }],
  fix: { text: 'Small gatherings in one room', sources: ['e1'] },
};
const number = {
  where: 'specs[0]', claim: 'Battery 20 hours', severity: 'error', kind: 'number',
  problem: 'The maker says 24 hours.',
  evidence: [{ source: 's1', stance: 'contradicts', says: 'Lists 24 hours of playtime.', quote: 'Up to 24 hours of playtime' }],
  fix: { text: '24 hours', sources: ['s1'] },
};
const unconfirmed = {
  where: 'owners.praises[0]', claim: 'Battery lasts', severity: 'error', kind: 'other',
  problem: 'The owner video cited is unreadable, so this can’t be confirmed.',
  evidence: [{ source: 'o1', stance: 'silent', says: 'Could not be read.' }],
};
const skipUnconfirmed = { where: 'verdict.skipIf[0]', claim: 'You need aux', severity: 'error', kind: 'other', problem: 'No readable source mentions aux.' };

const build = (opts) => runPipeline({ name: 'Acme Speaker 2', asin: 'B000TEST01' }, {
  client: fakeClaude({ ownerOpinionIds: ownerIds, ...opts }), ai: fakeGemini(), fetchImpl: fakeFetch(), now,
});

test('auto-fix: fixes a second check agrees with are applied, the unconfirmed is removed, nothing is left to read', async () => {
  const draft = await build({ factCheckIssues: [wording, number, unconfirmed] });
  assert.deepEqual(draft.verdict.verdict.bestFor[0], { text: 'Small gatherings in one room', sources: ['e1'] });
  assert.equal(draft.verdict.specs[0].value, '24 hours');
  assert.equal(draft.verdict.owners.praises.length, 0, 'removed: no readable source confirms it');
  const removed = draft.factCheck.issues.find((i) => i.where === 'owners.praises[0]');
  assert.equal(removed.severity, 'warning');
  assert.deepEqual(removed.removed, { section: 'Owners like', label: null, before: 'Battery lasts' });
  assert.equal(draft.factCheck.issues.filter((i) => i.severity === 'error').length, 0);
  assert.ok(draft.cost.entries.some((e) => e.step === 'verify-fixes'));
  assert.ok(draft.evidence.research && draft.evidence.analysis, 'what the fact-check read is kept for re-checks');

  // The draft page: no "check the review" items; one folded line says what was handled.
  const todo = tasksFor(draft);
  assert.equal(todo.tasks.length, 0);
  assert.equal(todo.handled.auto.length, 2);
  assert.equal(todo.handled.removed.length, 1);
  assert.equal(todo.photo.kind, 'choose');
  assert.equal(todo.publish.recommend, 'publish');
});

test('auto-fix: a fix the second check doubts is removed instead; emptying a required section stops the draft', async () => {
  await assert.rejects(
    build({ factCheckIssues: [{ ...skipUnconfirmed, fix: { text: 'You need a wired input', sources: ['e2'] } }], verifyResults: { 'verdict.skipIf[0]': { path: 'verdict.skipIf[0]', supported: false, why: 'Reviews B never says this.' } } }),
    (err) => err instanceof NotEnoughSources && /^Stopped after checking: .*“Skip if” would have nothing left/.test(err.message),
  );
  // A summary that can't be fixed can't simply be removed either.
  await assert.rejects(build({ factCheckIssues: [{ where: 'verdict.summary', claim: 'x', severity: 'error', problem: 'Says more than the sources.' }] }), /Stopped after checking: Summary couldn’t be confirmed/);
});

test('auto-fix: which items are fix candidates', () => {
  const verdict = { verdict: { bestFor: [{ text: 'A', sources: ['e1'] }], summary: 'S' }, sources: [{ id: 'e1' }], specs: [{ label: 'B', value: '1', source: 'e1' }] };
  const base = { severity: 'error', kind: 'wording', where: 'verdict.bestFor[0]', claim: 'A', problem: 'x', fix: { text: 'B', sources: ['e1'] } };
  assert.equal(fixCandidates(verdict, [base]).length, 1);
  assert.equal(fixCandidates(verdict, [{ ...base, where: 'specs[0]' }]).length, 1, 'spec rows too: the second check confirms them');
  assert.equal(fixCandidates(verdict, [{ ...base, where: 'verdict.summary' }])[0].field, true);
  assert.equal(fixCandidates(verdict, [{ ...base, fix: { text: 'B', sources: ['zz'] } }]).length, 0, 'unknown source');
  assert.equal(fixCandidates(verdict, [{ ...base, claim: 'Expert score for X' }]).length, 0, 'scores stay with the editor');
  assert.equal(fixCandidates(verdict, [base, base]).length, 1, 'one fix per sentence');
});

test('research: RTINGS, summary sites and deals posts are not used, and the editor is told why', async () => {
  assert.ok(PAYWALLED_SITES.includes('rtings.com') && BLOCKED_DOMAINS.includes('rtings.com'));
  const base = fakeClaude({ ownerOpinionIds: ownerIds });
  const stream = base.beta.messages.stream.bind(base.beta.messages);
  const extra = [
    { url: 'https://www.rtings.com/speaker/reviews/acme', outlet: 'RTINGS', title: 'Acme review', author: null, published: null, recommendation: 'recommends', publishedScore: { value: 7.7, scale: 10 }, pros: [], cons: [], findings: [], quote: null },
    { url: 'https://www.hifirated.com/acme', outlet: 'HiFiRated', title: 'Reviewer verdicts', author: null, published: null, recommendation: 'recommends', publishedScore: { value: 4.5, scale: 5 }, pros: [], cons: [], findings: [], quote: null },
    { url: 'https://deals.test/acme-black-friday-deal', outlet: 'Deals Daily', title: 'Acme is on sale', author: null, published: null, recommendation: 'recommends', publishedScore: null, pros: [], cons: [], findings: [], quote: null },
  ];
  base.beta.messages.stream = (params) => (params.system.startsWith('Turn research notes')
    ? { finalMessage: async () => ({ model: params.model, stop_reason: 'end_turn', usage: {}, content: [], parsed_output: { ...RESEARCH, expertReviews: [...RESEARCH.expertReviews, ...extra] } }) }
    : stream(params));
  const draft = await runPipeline({ name: 'Acme Speaker 2', asin: 'B000TEST01' }, { client: base, ai: fakeGemini(), fetchImpl: fakeFetch(), now });
  assert.deepEqual(draft.verdict.sources.filter((s) => s.type === 'expert').map((s) => s.outlet), ['Reviews A', 'Reviews B', 'Reviews C']);
  for (const n of ['Not used: RTINGS (members-only', 'Not used: HiFiRated (it summarizes', 'Not used: Deals Daily (it’s a deals post']) assert.ok(draft.notes.some((x) => x.startsWith(n)), n);
  assert.ok(tasksFor(draft).handled.notes.some((x) => x.startsWith('Not used: RTINGS')), 'shown in the "handled automatically" line');
});

test('draft page: only scores are decisions, each with a recommended choice; the choices are applied together', async () => {
  const draft = await build({ factCheckIssues: [] });
  const store = memoryStore();
  const scoreItem = { severity: 'error', where: 'sources (Reviews A)', claim: 'Expert score for Reviews A', problem: 'Expert score not verified. Kept 4/5. Open https://reviews-a.test/acme' };
  const line = { severity: 'error', where: 'verdict.skipIf[0]', claim: 'You need aux', problem: 'Old item from before re-checks.' };
  await store.saveDraft({ ...draft, factCheck: { issues: [scoreItem, line] } });
  const todo = tasksFor(await store.getDraft(draft.id));
  const [score, old] = todo.tasks;
  assert.equal(score.kind, 'score');
  assert.equal(score.title, 'Reviews A gave it 4/5 (4 out of 5 stars)?');
  // Only 2 other confirmed scores: keeping it is recommended.
  assert.equal(score.recommended, 'keep');
  assert.match(score.recommendReason, /fewer than 3 scores/);
  assert.equal(old.kind, 'line');
  assert.equal(old.recommended, 'remove');

  const after = await decideItems(store, draft.id, [{ index: 0, choice: 'keep' }, { index: 1, choice: 'remove' }]);
  assert.equal(after.factCheck.issues.filter((i) => i.severity === 'error').length, 0);
  assert.match(after.factCheck.issues[0].problem, /^Confirmed by the editor/);
  assert.equal(after.verdict.verdict.skipIf.length, 0);
  await assert.rejects(decideItems(store, draft.id, [{ index: 0, choice: 'keep' }]), /no longer open/);

  // "Use how the review sounds" and "Don't use" go through the score rules.
  await store.saveDraft({ ...draft, factCheck: { issues: [scoreItem] } });
  const worded = await decideItems(store, draft.id, [{ index: 0, choice: 'wording', recommendation: 'recommends' }]);
  assert.equal(worded.verdict.sources.find((s) => s.id === 'e1').score.basis, 'editor');
  assert.ok(await approveDraft(store, draft.id, { useImage: true }));
});

test('re-check: asked for in /admin, run on the Mac; settles items, keeps editor actions, adds the cost; can stop a draft', async () => {
  const draft = await build({ factCheckIssues: [] });
  const store = memoryStore();
  const { evidence: _e, ...old } = draft;
  old.factCheck = { ...old.factCheck, issues: [
    { severity: 'error', where: 'verdict.bestFor[0]', claim: 'Parties', problem: 'Old item.' },
    { severity: 'warning', where: null, claim: 'x', problem: 'Edited by the editor (verdict.skipIf[0]): something.' },
  ] };
  await store.saveDraft(old);
  assert.equal((await requestRecheck(store, old.id, { now })).recheckRequestedAt, now.toISOString());

  const client = fakeClaude({ factCheckIssues: [wording, number, unconfirmed] });
  const { results, spentUsd } = await processRechecks(store, { client, fetchImpl: fakeFetch(), now });
  assert.deepEqual([results[0].autoFixed, results[0].removed, results[0].stopped], [2, 1, null]);
  const after = await store.getDraft(old.id);
  assert.equal(after.recheckRequestedAt, undefined);
  assert.equal(after.verdict.verdict.bestFor[0].text, 'Small gatherings in one room');
  const problems = after.factCheck.issues.map((i) => i.problem);
  assert.ok(!problems.includes('Old item.'));
  assert.ok(problems.some((p) => p.startsWith('Edited by the editor')));
  assert.equal(after.cost.totalUsd, Math.round((draft.cost.totalUsd + spentUsd) * 10000) / 10000);
  assert.equal(after.evidence.research.pages.length, 4, 'older drafts: the pages are read again');

  // Too much unconfirmed: the draft stops instead of going to review.
  const r = await recheckDraft(store, old.id, { client: fakeClaude({ factCheckIssues: [skipUnconfirmed] }), fetchImpl: fakeFetch(), now });
  assert.match(r.stopped, /“Skip if” would have nothing left/);
  assert.equal((await store.getDraft(old.id)).status, 'stopped');
  await assert.rejects(recheckDraft(store, old.id, { client }), /already stopped/);
});
