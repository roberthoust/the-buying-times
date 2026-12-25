// "Re-check this draft": runs the fact-check and the automatic fixes again on
// a draft that already exists (about $0.15-0.25), so drafts made before the
// fact-check gave evidence and fixes get them too. Requested in
// /admin and run locally (npm run recheck, or the queue run).
import { CostLog } from './cost.js';
import { factCheck as runFactCheck } from './steps/factcheck.js';
import { fetchPageHtml } from './steps/scorecheck.js';
import { settleChecks } from './autofix.js';
import { autoFix } from './review.js';
import { gateFor } from './gate.js';
import { blockedSources } from './ownerVideoRules.js';
import { verdictProblems } from '../src/lib/verdictSchema.js';

const PAGE_CHARS = 12000;

export function pageText(html) {
  return String(html || '')
    .replace(/<(script|style|noscript|svg|nav|footer|header)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, '’').replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, PAGE_CHARS);
}

// Drafts made before evidence was saved: read the expert and spec pages again
// (plain fetch, only where robots.txt allows) so the fact-check has the text.
export async function evidenceFromPages(verdict, { fetchImpl = fetch } = {}) {
  const pages = (verdict.sources || []).filter((s) => s.type !== 'owner');
  const expertPages = await Promise.all(pages.map(async (s) => {
    const html = await fetchPageHtml(s.url, { fetchImpl });
    return { id: s.id, type: s.type, outlet: s.outlet, url: s.url, ...(s.score ? { score: s.score } : {}), pageText: html ? pageText(html) : '(page could not be read)' };
  }));
  return {
    research: { note: 'Text of each expert and spec page, read again for this re-check.', pages: expertPages },
    analysis: { owners: verdict.owners, ownerSources: (verdict.sources || []).filter((s) => s.type === 'owner') },
  };
}

// Manual changes and the score check's own items are kept; the fact-check's
// earlier items are replaced by the new ones.
const KEEP = /^(Auto-fixed|Removed: couldn’t confirm|Edited by the editor|Suggested fix applied|Printed score not used|Score not shown|Confirmed by the editor)/;
const kept = (issues = []) => issues.filter((i) => /^Expert score for /.test(i.claim || '') || (i.severity === 'warning' && KEEP.test(i.problem || '')));

export async function recheckDraft(store, id, { client, fetchImpl = fetch, now = new Date() } = {}) {
  const draft = await store.getDraft(id);
  if (!draft) throw Object.assign(new Error('Draft not found'), { status: 404 });
  if (draft.status !== 'pending') throw Object.assign(new Error(`Draft is already ${draft.status}`), { status: 409 });
  // The owner count and share can't be corrected without new research, so
  // nothing is spent on checking a draft that counts a blocked video.
  const blocked = blockedSources(draft.verdict);
  if (blocked.length) {
    const stopped = `It uses ${blocked.length} blocked owner ${blocked.length === 1 ? 'video' : 'videos'} (${blocked.map((s) => s.id).join(', ')}). Research the product again.`;
    const { recheckRequestedAt: _request, ...unasked } = draft;
    const updated = { ...unasked, status: 'stopped', stoppedReason: stopped, stoppedAt: now.toISOString() };
    await store.saveDraft(updated);
    return { draft: updated, costUsd: 0, autoFixed: 0, removed: 0, stopped };
  }
  const costLog = new CostLog();
  const evidence = draft.evidence || (await evidenceFromPages(draft.verdict, { fetchImpl }));
  const fc = await runFactCheck({ draft: draft.verdict, research: evidence.research, analysis: evidence.analysis }, { costLog, client });
  const merged = autoFix(draft.verdict, { issues: [...kept(draft.factCheck?.issues), ...fc.issues] });
  const worded = await settleChecks({ verdict: merged.verdict, issues: merged.issues, research: evidence.research, analysis: evidence.analysis }, { costLog, client });
  const factCheck = { ...draft.factCheck, overall: fc.overall, issues: worded.issues };
  const problems = verdictProblems(worded.verdict);
  const spent = costLog.summary();
  const cost = draft.cost
    ? { totalUsd: Math.round((draft.cost.totalUsd + spent.totalUsd) * 10000) / 10000, entries: [...draft.cost.entries, ...spent.entries.map((e) => ({ ...e, step: `recheck:${e.step}` }))] }
    : spent;
  const { recheckRequestedAt: _asked, ...rest } = draft;
  const updated = {
    ...rest,
    // Can't be settled without reading the reviews by hand: it stops instead.
    ...(worded.stopped ? { status: 'stopped', stoppedReason: worded.stopped, stoppedAt: now.toISOString() } : {}),
    verdict: worded.verdict,
    factCheck,
    problems,
    gate: gateFor(worded.verdict, { problems, factCheck }),
    evidence,
    cost,
    recheckedAt: now.toISOString(),
    recheckCostUsd: spent.totalUsd,
  };
  await store.saveDraft(updated);
  return { draft: updated, costUsd: spent.totalUsd, autoFixed: worded.autoFixed, removed: worded.removed, stopped: worded.stopped };
}

// Runs the re-checks asked for in /admin, oldest first,
// stopping once maxUsd is spent.
export async function processRechecks(store, { maxUsd = 2, log = () => {}, ...options } = {}) {
  const asked = (await store.listDrafts()).filter((d) => d.status === 'pending' && d.recheckRequestedAt)
    .sort((a, b) => a.recheckRequestedAt.localeCompare(b.recheckRequestedAt));
  const results = [];
  let spent = 0;
  for (const d of asked) {
    if (spent >= maxUsd) break;
    try {
      const r = await recheckDraft(store, d.id, options);
      spent += r.costUsd;
      results.push({ ok: true, id: d.id, costUsd: r.costUsd, autoFixed: r.autoFixed, removed: r.removed, stopped: r.stopped || null });
      log(r.stopped ? `Re-checked ${d.id}: $${r.costUsd.toFixed(2)}. Stopped: ${r.stopped}` : `Re-checked ${d.id}: $${r.costUsd.toFixed(2)}, ${r.autoFixed} fixed, ${r.removed} removed`);
    } catch (err) {
      results.push({ ok: false, id: d.id, error: err.message });
      log(`Re-check failed for ${d.id}: ${err.message}`);
    }
  }
  return { results, spentUsd: spent };
}
