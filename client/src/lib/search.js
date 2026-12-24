// Site search over what is published: verdicts, comparison articles, "Best"
// guides and common problems pages. The index is built from the same data the
// pages are built from, so it is fixed at build time and needs no server, no
// API and no running cost. Pure functions, so they can be tested without a build.

const TYPE_ORDER = { guide: 0, verdict: 1, comparison: 2, problems: 3 };
export const TYPE_LABEL = { verdict: 'Verdict', guide: 'Best picks', comparison: 'Comparison', problems: 'Common problems' };

// Lowercase words, with "WH-1000XM5" also findable as "wh1000xm5".
const words = (text) => String(text || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
const compact = (text) => words(text).join('');

// `verdicts` need .computed; `categoryName(v)` and `subName(v)` give a
// verdict's category and product-type names.
export function buildSearchIndex({ verdicts = [], comparisons = [], guides = [], usePages = [], problems = [], categoryName = () => '', subName = () => '' }) {
  const bySlug = new Map(verdicts.map((v) => [v.slug, v]));
  const entry = (type, title, url, meta, keywords) => {
    const text = [title, ...keywords].join(' ');
    return { type, title, url, meta, titleWords: words(title), words: [...new Set(words(text))], compact: compact(text) };
  };
  const about = (v) => [v.productName, v.brand, categoryName(v), subName(v)];
  return [
    ...verdicts.map((v) => entry('verdict', v.productName, `/reviews/${v.slug}`,
      v.computed?.score != null ? `${v.computed.score.toFixed(1)}/10, ${v.computed.label}` : 'Verdict', [...about(v), 'review verdict'])),
    ...guides.map((g) => entry('guide', `The best ${g.name.toLowerCase()}`, `/best/${g.slug}`, `${g.verdicts.length} ranked`,
      [g.name, g.slug, ...g.verdicts.flatMap((v) => [categoryName(v)]), 'best guide ranked'])),
    ...usePages.map((p) => entry('guide', `Best ${(subName(p.picks[0].v) || p.type).toLowerCase()} for ${p.for}`, `/best/${p.slug}`, `${p.picks.length} picks`,
      [p.label, p.for, p.type, ...p.picks.map((x) => categoryName(x.v)), 'best guide'])),
    ...comparisons.filter((c) => bySlug.has(c.a) && bySlug.has(c.b)).map((c) => {
      const [a, b] = [bySlug.get(c.a), bySlug.get(c.b)];
      return entry('comparison', `${a.productName} vs ${b.productName}`, `/compare/${c.slug}`, 'Head to head', [...about(a), ...about(b), 'vs versus compare']);
    }),
    ...problems.filter((p) => bySlug.has(p.slug)).map((p) => {
      const v = bySlug.get(p.slug);
      return entry('problems', `${v.productName} problems`, `/problems/${p.slug}`, 'What owners report', [...about(v), 'problems issues complaints']);
    }),
  ];
}

// Every word of the query must match: the start of a word in the entry, or a
// part of its run-together text ("xm5" finds "WH-1000XM5"). Title matches rank
// first; on a tie a "Best" guide comes first (a search for a product type
// most likely wants the ranked guide), then verdicts, comparisons, problems.
export function searchIndex(index, query, limit = 20) {
  const q = words(query);
  if (!q.length) return [];
  const results = [];
  for (const e of index) {
    let score = 0;
    let ok = true;
    for (const term of q) {
      if (e.titleWords.some((w) => w.startsWith(term))) score += 3;
      else if (e.words.some((w) => w.startsWith(term))) score += 2;
      else if (term.length >= 2 && e.compact.includes(term)) score += 1;
      else { ok = false; break; }
    }
    if (ok) results.push({ ...e, score });
  }
  return results
    .sort((a, b) => b.score - a.score || TYPE_ORDER[a.type] - TYPE_ORDER[b.type] || a.title.localeCompare(b.title))
    .slice(0, limit)
    .map(({ type, title, url, meta }) => ({ type, title, url, meta }));
}
