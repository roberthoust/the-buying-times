// Fixing fact-check items without the JSON editor. Shared by /admin (to show
// what a fix changes) and the server (to apply it). Pure functions on the
// verdict object.

// The parts of a verdict that can be fixed one item at a time. A fact-check
// "where" such as "verdict.bestFor[1]", "bestFor[0], experts.points[2]" or
// "specs[2] (Battery)" points at the first of these it names.
const ITEM = /\b(?:verdict\.)?(bestFor|skipIf)\[(\d+)\]|\b(experts\.points|owners\.(?:praises|complaints|problemsOverTime)|disagreements|specs|alternatives)\[(\d+)\]/;

export function itemPath(where = '') {
  const m = String(where).match(ITEM);
  if (!m) return null;
  return m[1] ? `verdict.${m[1]}[${m[2]}]` : `${m[3]}[${m[4]}]`;
}

const parse = (path) => path.match(/^(.+)\[(\d+)\]$/);
function listAt(verdict, path) {
  const [, list] = parse(path);
  return list.split('.').reduce((o, k) => (o ? o[k] : undefined), verdict);
}

// The item at a path, as the edit form needs it: claims have text and
// sources; spec rows have a value and one source.
export function editableItem(verdict, where) {
  const path = itemPath(where);
  if (!path) return null;
  const [, , i] = parse(path);
  const item = listAt(verdict, path)?.[Number(i)];
  if (!item) return null;
  if (path.startsWith('specs[')) return { path, kind: 'spec', label: item.label, text: item.value, sources: [item.source] };
  return { path, kind: 'claim', label: item.heading || item.topic || item.name || null, text: item.text, sources: item.sources || [] };
}

// A copy of the verdict with one item's text and sources changed.
export function withItem(verdict, path, { text, sources }) {
  const [, list, i] = parse(path);
  const copy = structuredClone(verdict);
  const arr = listAt(copy, path);
  if (!Array.isArray(arr) || !arr[Number(i)]) throw new Error(`Nothing at ${path}`);
  if (!list) throw new Error(`Nothing at ${path}`);
  const ids = new Set(copy.sources.map((s) => s.id));
  const cleanText = String(text ?? '').trim();
  if (!cleanText) throw new Error('The text can’t be empty.');
  const cleanSources = [...new Set(sources || [])].filter((id) => ids.has(id));
  if (!cleanSources.length) throw new Error('Pick at least one source.');
  if (path.startsWith('specs[')) arr[Number(i)] = { ...arr[Number(i)], value: cleanText, source: cleanSources[0] };
  else arr[Number(i)] = { ...arr[Number(i)], text: cleanText, sources: cleanSources };
  return copy;
}

// One page listed twice, as an expert review and as a spec source, with the
// reviewer's opinions credited to the spec copy. The fix: every reference to
// the spec copy points at the review instead, and the duplicate is removed.
export function duplicateSources(verdict) {
  const experts = new Map(verdict.sources.filter((s) => s.type === 'expert').map((s) => [s.url, s.id]));
  return verdict.sources.filter((s) => s.type === 'spec' && experts.has(s.url)).map((s) => ({ from: s.id, to: experts.get(s.url), outlet: s.outlet }));
}

function remap(node, map) {
  if (Array.isArray(node)) return node.map((x) => remap(x, map));
  if (!node || typeof node !== 'object') return node;
  const out = {};
  for (const [k, v] of Object.entries(node)) {
    if (k === 'sources' && Array.isArray(v) && v.every((x) => typeof x === 'string')) out[k] = [...new Set(v.map((id) => map[id] || id))];
    else if (k === 'source' && typeof v === 'string') out[k] = map[v] || v;
    else out[k] = remap(v, map);
  }
  return out;
}

export function mergeDuplicateSources(verdict) {
  const dups = duplicateSources(verdict);
  if (!dups.length) return { verdict, changes: [] };
  const map = Object.fromEntries(dups.map((d) => [d.from, d.to]));
  const { sources, ...rest } = verdict;
  const next = { ...remap(rest, map), sources: sources.filter((s) => !map[s.id]) };
  const count = JSON.stringify(rest).match(new RegExp(`"(${Object.keys(map).join('|')})"`, 'g'))?.length || 0;
  return { verdict: next, changes: dups.map((d) => `${d.outlet} was listed twice (${d.from} and ${d.to}, the same page). ${count} references to ${d.from} now point to its review, ${d.to}.`) };
}

// A fact-check item that the duplicate-source fix answers: it names both ids.
export const answeredByMerge = (issue, dups) => dups.some((d) => new RegExp(`\\b${d.from}\\b`).test(issue.problem) && new RegExp(`\\b${d.to}\\b`).test(issue.problem));

// Every sentence and spec row that can be changed in /admin, in page order.
const SECTIONS = [
  ['verdict.bestFor', 'Best for'], ['verdict.skipIf', 'Skip if'], ['experts.points', 'What experts say'],
  ['owners.praises', 'Owners like'], ['owners.complaints', 'Owners complain about'], ['owners.problemsOverTime', 'Problems over time'],
  ['disagreements', 'Where sources disagree'], ['specs', 'Specs'], ['alternatives', 'Alternatives'],
];
// The page section a path is in, e.g. verdict.bestFor[0] -> "Best for".
export function sectionOf(path) {
  const list = String(path || '').replace(/\[\d+\]$/, '');
  return SECTIONS.find(([l]) => l === list)?.[1] || null;
}

export function editableItems(verdict) {
  return SECTIONS.flatMap(([list, section]) => {
    const arr = list.split('.').reduce((o, k) => (o ? o[k] : undefined), verdict) || [];
    return arr.map((_, i) => ({ section, ...editableItem(verdict, `${list}[${i}]`) }));
  });
}
