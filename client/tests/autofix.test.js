// Wording fixes applied automatically (when a second check agrees), the
// evidence shown for each item left to check, and "Re-check this draft".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runPipeline } from '../pipeline/run.js';
import { requestRecheck } from '../pipeline/review.js';
import { processRechecks, recheckDraft } from '../pipeline/recheck.js';
import { wordingCandidates } from '../pipeline/autofix.js';
import { checklistFor } from '../src/pages/admin/status.js';
import { fakeClaude, fakeFetch, fakeGemini, memoryStore } from './fakes.js';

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
const doubtful = {
  where: 'verdict.skipIf[0]', claim: 'You need aux', severity: 'error', kind: 'wording',
  problem: 'No source mentions an aux input.',
  evidence: [{ source: 'e1', stance: 'silent', says: 'Does not mention inputs.' }],
  fix: { text: 'You need a wired input', sources: ['e2'] },
};
const number = {
  where: 'specs[0]', claim: 'Battery 20 hours', severity: 'error', kind: 'number',
  problem: 'The maker says 24 hours.',
  evidence: [{ source: 's1', stance: 'contradicts', says: 'Lists 24 hours of playtime.', quote: 'Up to 24 hours of playtime' }],
  fix: { text: '24 hours', sources: ['s1'] },
};

const build = (opts) => runPipeline({ name: 'Acme Speaker 2', asin: 'B000TEST01' }, {
  client: fakeClaude({ ownerOpinionIds: ownerIds, ...opts }), ai: fakeGemini(), fetchImpl: fakeFetch(), now,
});

test('auto-fix: a wording fix the second check agrees with is applied; doubts, numbers and specs stay with the editor', async () => {
  const draft = await build({
    factCheckIssues: [wording, doubtful, number],
    verifyResults: { 'verdict.skipIf[0]': { path: 'verdict.skipIf[0]', supported: false, why: 'Reviews B never mentions a wired input.' } },
  });
  // Applied without a tick.
  assert.deepEqual(draft.verdict.verdict.bestFor[0], { text: 'Small gatherings in one room', sources: ['e1'] });
  const fixed = draft.factCheck.issues.find((i) => i.where === 'verdict.bestFor[0]');
  assert.equal(fixed.severity, 'warning');
  assert.deepEqual(fixed.autoFixed, { before: 'Parties', after: 'Small gatherings in one room', sources: ['e1'], why: 'The cited sources say this.' });
  // Not applied: the second check doubted it, and spec numbers are never auto-fixed.
  assert.equal(draft.verdict.verdict.skipIf[0].text, 'You need aux');
  assert.equal(draft.verdict.specs[0].value, '20 hours');
  assert.equal(draft.factCheck.issues.find((i) => i.where === 'verdict.skipIf[0]').secondCheck, 'Reviews B never mentions a wired input.');
  assert.ok(draft.cost.entries.some((e) => e.step === 'verify-fixes'));
  assert.ok(draft.evidence.research && draft.evidence.analysis, 'what the fact-check read is kept for re-checks');

  // In /admin: each item left shows its section, the sentence, what each source says, and a recommendation.
  const items = checklistFor(draft);
  const musts = items.filter((i) => i.kind === 'must');
  assert.equal(musts.length, 2);
  const skip = musts.find((i) => i.where === 'verdict.skipIf[0]');
  assert.equal(skip.section, 'Skip if');
  assert.equal(skip.editable.text, 'You need aux');
  assert.deepEqual(skip.evidence, [{ source: 'e1', stance: 'silent', says: 'Does not mention inputs.', outlet: 'Reviews A', url: 'https://reviews-a.test/acme', type: 'expert' }]);
  assert.equal(skip.recommend, 'check');
  const spec = musts.find((i) => i.where === 'specs[0]');
  assert.equal(spec.recommend, 'apply');
  assert.equal(spec.evidence[0].quote, 'Up to 24 hours of playtime');
  const auto = items.filter((i) => i.kind === 'auto');
  assert.equal(auto.length, 1);
  assert.equal(auto[0].section, 'Best for');
  assert.deepEqual(auto[0].sourceNames, ['Reviews A']);
});

test('auto-fix: only wording or source items with a usable fix are candidates', () => {
  const verdict = { verdict: { bestFor: [{ text: 'A', sources: ['e1'] }] }, sources: [{ id: 'e1' }], specs: [{ label: 'B', value: '1', source: 'e1' }] };
  const base = { severity: 'error', kind: 'wording', where: 'verdict.bestFor[0]', claim: 'A', problem: 'x', fix: { text: 'B', sources: ['e1'] } };
  assert.equal(wordingCandidates(verdict, [base]).length, 1);
  assert.equal(wordingCandidates(verdict, [{ ...base, kind: 'other' }]).length, 0);
  assert.equal(wordingCandidates(verdict, [{ ...base, kind: undefined }]).length, 0, 'older items without a kind stay with the editor');
  assert.equal(wordingCandidates(verdict, [{ ...base, fix: { text: 'B', sources: ['zz'] } }]).length, 0, 'unknown source');
  assert.equal(wordingCandidates(verdict, [{ ...base, where: 'specs[0]' }]).length, 0, 'spec rows');
  assert.equal(wordingCandidates(verdict, [{ ...base, claim: 'Expert score for X' }]).length, 0, 'scores');
  assert.equal(wordingCandidates(verdict, [base, base]).length, 1, 'one fix per sentence');
});

test('re-check: asked for in /admin, run on the Mac; replaces the fact-check items, keeps editor actions, adds the cost', async () => {
  const draft = await build({ factCheckIssues: [] });
  const store = memoryStore();
  // An older draft: no saved evidence, an old item without evidence, and an editor action.
  const { evidence: _e, ...old } = draft;
  old.factCheck = { ...old.factCheck, issues: [
    { severity: 'error', where: 'verdict.bestFor[0]', claim: 'Parties', problem: 'Old item.' },
    { severity: 'warning', where: null, claim: 'x', problem: 'Edited by the editor (verdict.skipIf[0]): something.' },
  ] };
  await store.saveDraft(old);
  const asked = await requestRecheck(store, old.id, { now });
  assert.equal(asked.recheckRequestedAt, now.toISOString());

  const client = fakeClaude({ factCheckIssues: [wording, number] });
  const { results, spentUsd } = await processRechecks(store, { client, fetchImpl: fakeFetch(), now });
  assert.equal(results.length, 1);
  assert.equal(results[0].autoFixed, 1);
  assert.ok(spentUsd > 0);
  const after = await store.getDraft(old.id);
  assert.equal(after.recheckRequestedAt, undefined);
  assert.equal(after.recheckedAt, now.toISOString());
  assert.equal(after.verdict.verdict.bestFor[0].text, 'Small gatherings in one room');
  const problems = after.factCheck.issues.map((i) => i.problem);
  assert.ok(!problems.includes('Old item.'));
  assert.ok(problems.some((p) => p.startsWith('Edited by the editor')));
  assert.ok(after.factCheck.issues.some((i) => i.where === 'specs[0]' && i.severity === 'error'));
  assert.equal(after.cost.totalUsd, Math.round((draft.cost.totalUsd + spentUsd) * 10000) / 10000);
  assert.ok(after.cost.entries.some((e) => e.step === 'recheck:fact-check'));
  // The page text was read again, because the old draft had no saved evidence.
  assert.equal(after.evidence.research.pages.length, 4);

  // Nothing waiting: nothing runs. Approved drafts can't be re-checked.
  assert.equal((await processRechecks(store, { client, fetchImpl: fakeFetch(), now })).results.length, 0);
  await store.saveDraft({ ...after, status: 'approved' });
  await assert.rejects(recheckDraft(store, old.id, { client }), /already approved/);
});
