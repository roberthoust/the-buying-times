// Wording fixes the editor doesn't need to tick: when the fact-check says a
// sentence claims more (or other) than its sources, or cites the wrong
// source, it writes the corrected sentence. A second, independent check
// re-reads the sources; only if it agrees is the fix applied, and the item
// becomes an "Auto-fixed" note (before, after, why). Scores, spec numbers and
// anything else stay with the editor.
import { editableItem, itemPath, withItem } from '../src/lib/fixes.js';
import { verifyFixes } from './steps/factcheck.js';

const AUTO_KINDS = new Set(['wording', 'source']);

export function wordingCandidates(verdict, issues = []) {
  const ids = new Set((verdict.sources || []).map((s) => s.id));
  const seen = new Set();
  const out = [];
  issues.forEach((i, index) => {
    if (i.severity !== 'error' || !i.fix || !AUTO_KINDS.has(i.kind)) return;
    if (/^Expert score for /.test(i.claim || '')) return;
    const path = itemPath(i.where);
    // Spec rows are numbers and product facts: the editor checks those.
    if (!path || path.startsWith('specs[') || seen.has(path)) return;
    const item = editableItem(verdict, path);
    const sources = [...new Set(i.fix.sources || [])];
    if (!item || !String(i.fix.text || '').trim() || !sources.length || !sources.every((s) => ids.has(s))) return;
    seen.add(path);
    out.push({ index, path, before: item.text, after: i.fix.text.trim(), sources });
  });
  return out;
}

export async function applyWordingFixes({ verdict, issues, research, analysis }, { costLog, client, verify = verifyFixes } = {}) {
  const candidates = wordingCandidates(verdict, issues);
  if (!candidates.length) return { verdict, issues, autoFixed: 0 };
  const { results } = await verify(
    { fixes: candidates.map(({ path, before, after, sources }) => ({ path, before, after, sources })), sources: verdict.sources, research, analysis },
    { costLog, client },
  );
  const byPath = new Map((results || []).map((r) => [r.path, r]));
  let next = verdict;
  const out = [...issues];
  let autoFixed = 0;
  for (const c of candidates) {
    const r = byPath.get(c.path);
    const issue = issues[c.index];
    if (!r?.supported) {
      // Left for the editor, with the second check's doubt attached.
      if (r) out[c.index] = { ...issue, secondCheck: r.why };
      continue;
    }
    try {
      next = withItem(next, c.path, { text: c.after, sources: c.sources });
    } catch {
      continue;
    }
    autoFixed += 1;
    out[c.index] = {
      severity: 'warning',
      claim: issue.claim,
      where: issue.where,
      problem: `Auto-fixed: ${issue.problem}`,
      autoFixed: { before: c.before, after: c.after, sources: c.sources, why: r.why },
      ...(issue.evidence ? { evidence: issue.evidence } : {}),
    };
  }
  return { verdict: next, issues: out, autoFixed };
}
