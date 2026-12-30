// After the fact-check, settle every wording item automatically, so approving a
// draft never requires reading a review:
// - A wrong or overstated sentence (or spec row) is corrected when a second,
//   independent check re-reads the sources and agrees: "Auto-fixed".
// - Errors come first: when an error and a warning are about the same line, the
//   error's correction is used.
// - Anything that still can't be confirmed (paywalled or unreadable page,
//   unclear source) is removed: "Removed: couldn't confirm".
// - If that would empty a required section, or leave fewer than 3 expert
//   reviews cited, the draft stops instead of going to review.
// Expert score items are left for manual review.
import { editableItem, itemPath, sectionOf, withItem } from '../src/lib/fixes.js';
import { MIN_EXPERTS } from '../src/lib/score.js';
import { verdictProblems } from '../src/lib/verdictSchema.js';
import { verifyFixes } from './steps/factcheck.js';

const TEXT_FIELDS = { 'verdict.summary': 'Summary', 'experts.summary': 'What experts say (summary)', 'owners.summary': 'What owners say (summary)' };
const textField = (where) => Object.keys(TEXT_FIELDS).find((f) => new RegExp(`(^|[^\\w.])${f.replace('.', '\\.')}\\b(?!\\[)`).test(String(where || '')));
const getField = (v, f) => f.split('.').reduce((o, k) => o?.[k], v);
const setField = (v, f, text) => {
  const copy = structuredClone(v);
  const [a, b] = f.split('.');
  copy[a] = { ...copy[a], [b]: text };
  return copy;
};
const isScore = (i) => /^Expert score for /.test(i.claim || '');
const open = (i) => i.severity === 'error' && !isScore(i);
// A warning (an overstatement, a vague line) is corrected the same way when
// the fact-check wrote a fix, but never removed: it stays as a note.
const fixable = (i) => !isScore(i) && !i.autoFixed && !i.removed && Boolean(String(i.fix?.text || '').trim());
const firstSentence = (t = '') => (String(t).match(/^.*?[.!?](\s|$)/)?.[0] || String(t)).trim();

// Required: something in each of these, and at least MIN_EXPERTS expert reviews cited.
export const MINIMUMS = [['verdict.bestFor', 'Best for', 1], ['verdict.skipIf', 'Skip if', 1], ['experts.points', 'What experts say', 1]];

export function fixCandidates(verdict, issues = []) {
  const ids = new Set((verdict.sources || []).map((s) => s.id));
  const seen = new Set();
  const out = [];
  const order = issues.map((i, index) => [i, index]).sort(([a], [b]) => Number(b.severity === 'error') - Number(a.severity === 'error'));
  order.forEach(([i, index]) => {
    if (!fixable(i)) return;
    const field = textField(i.where);
    const path = field ? null : itemPath(i.where);
    const key = field || path;
    if (!key || seen.has(key)) return;
    if (field) {
      seen.add(key);
      out.push({ index, path: field, field: true, before: getField(verdict, field), after: i.fix.text.trim(), sources: (i.fix.sources || []).filter((s) => ids.has(s)) });
      return;
    }
    const item = editableItem(verdict, path);
    const sources = [...new Set(i.fix.sources || [])];
    if (!item || !sources.length || !sources.every((s) => ids.has(s))) return;
    seen.add(key);
    out.push({ index, path, before: item.text, after: i.fix.text.trim(), sources });
  });
  return out;
}

function citedExperts(verdict) {
  const experts = new Set((verdict.sources || []).filter((s) => s.type === 'expert').map((s) => s.id));
  const cited = new Set();
  const walk = (o) => {
    if (Array.isArray(o)) return o.forEach(walk);
    if (o && typeof o === 'object') {
      for (const id of Array.isArray(o.sources) ? o.sources : []) if (experts.has(id)) cited.add(id);
      if (experts.has(o.source)) cited.add(o.source);
      Object.entries(o).forEach(([k, val]) => { if (k !== 'sources') walk(val); });
    }
  };
  const { sources: _s, ...rest } = verdict;
  walk(rest);
  return cited.size;
}

const removedNote = (i, extra) => ({
  severity: 'warning', claim: i.claim, where: i.where, problem: `Removed: couldn’t confirm: ${i.problem}`,
  removed: extra, ...(i.evidence ? { evidence: i.evidence } : {}),
});

// Removes every item that is still open; says why the draft must stop, if it must.
export function removeUnconfirmed(verdict, issues) {
  const out = [...issues];
  const next = structuredClone(verdict);
  const removals = [];
  let stopped = null;
  issues.forEach((i, index) => {
    if (!open(i)) return;
    const quote = String(i.where || '').match(/\bsources\[(\d+)\]\.quote\b/);
    if (quote && next.sources[Number(quote[1])]?.quote) {
      const s = next.sources[Number(quote[1])];
      out[index] = removedNote(i, { section: `Quote from ${s.outlet}`, before: s.quote });
      delete s.quote;
      return;
    }
    const path = textField(i.where) ? null : itemPath(i.where);
    if (!path) {
      // A summary, or something that isn't one line: it can't just be removed.
      stopped ||= `${TEXT_FIELDS[textField(i.where)] || 'A part of the page'} couldn’t be confirmed or fixed: ${firstSentence(i.problem)}`;
      return;
    }
    removals.push({ path, index, n: Number(path.match(/\[(\d+)\]$/)[1]) });
  });
  // From the end of each list first, so earlier positions stay right.
  const done = new Set();
  for (const { path, index, n } of removals.sort((a, b) => b.n - a.n)) {
    const i = issues[index];
    if (done.has(path)) {
      out[index] = removedNote(i, { section: sectionOf(path), before: null });
      continue;
    }
    done.add(path);
    const item = editableItem(next, path);
    const arr = path.replace(/\[\d+\]$/, '').split('.').reduce((o, k) => o?.[k], next);
    if (!Array.isArray(arr) || !arr[n]) continue;
    arr.splice(n, 1);
    out[index] = removedNote(i, { section: sectionOf(path), label: item?.label || null, before: item?.text ?? null });
  }
  // Only what the removals caused stops a draft.
  if (!removals.length && out.every((x, k) => x === issues[k])) return { verdict, issues: out, removed: 0, stopped };
  for (const [list, name, min] of MINIMUMS) {
    const before = (list.split('.').reduce((o, k) => o?.[k], verdict) || []).length;
    const arr = list.split('.').reduce((o, k) => o?.[k], next) || [];
    if (arr.length < min && arr.length < before) stopped ||= `After removing what couldn’t be confirmed, “${name}” would have ${arr.length ? `only ${arr.length}` : 'nothing'} left.`;
  }
  const cited = citedExperts(next);
  if (cited < MIN_EXPERTS && cited < citedExperts(verdict)) stopped ||= `After removing what couldn’t be confirmed, only ${cited} expert ${cited === 1 ? 'review is' : 'reviews are'} still used (need ${MIN_EXPERTS}).`;
  const problems = verdictProblems(next);
  if (problems.length) stopped ||= `After removing what couldn’t be confirmed, the page has a format problem: ${problems[0]}`;
  return { verdict: next, issues: out, removed: out.filter((x) => x.removed).length - issues.filter((x) => x.removed).length, stopped };
}

export async function applyWordingFixes({ verdict, issues, research, analysis, pages }, { costLog, client, verify = verifyFixes } = {}) {
  const candidates = fixCandidates(verdict, issues);
  let next = verdict;
  const out = [...issues];
  let autoFixed = 0;
  if (!candidates.length) return { verdict, issues, autoFixed };
  const { results } = await verify(
    { fixes: candidates.map(({ path, before, after, sources }) => ({ path, before, after, sources })), sources: verdict.sources, research, analysis, pages },
    { costLog, client },
  );
  const byPath = new Map((results || []).map((r) => [r.path, r]));
  for (const c of candidates) {
    const r = byPath.get(c.path);
    const issue = issues[c.index];
    if (!r?.supported) {
      if (r) out[c.index] = { ...issue, secondCheck: r.why };
      continue;
    }
    try {
      next = c.field ? setField(next, c.path, c.after) : withItem(next, c.path, { text: c.after, sources: c.sources });
    } catch {
      continue;
    }
    autoFixed += 1;
    out[c.index] = {
      severity: 'warning', claim: issue.claim, where: issue.where, problem: `Auto-fixed: ${issue.problem}`,
      autoFixed: { before: c.before, after: c.after, sources: c.sources, why: r.why },
      ...(issue.evidence ? { evidence: issue.evidence } : {}),
    };
  }
  return { verdict: next, issues: out, autoFixed };
}

// Both steps, as the pipeline and the re-check run them.
export async function settleChecks(input, options = {}) {
  const fixed = await applyWordingFixes(input, options);
  const cleaned = removeUnconfirmed(fixed.verdict, fixed.issues);
  return { ...cleaned, autoFixed: fixed.autoFixed };
}
