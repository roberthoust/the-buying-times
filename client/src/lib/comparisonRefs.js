// Citations in comparison articles: "a:e1" is source e1 of verdict A.
// Kept apart from comparisonSchema.js so the site's pages don't load zod.

// "a:e1" -> { side: 'a', id: 'e1' }
export function parseRef(ref) {
  const m = /^([ab]):([a-z0-9-]+)$/i.exec(ref);
  return m ? { side: m[1].toLowerCase(), id: m[2] } : null;
}

// Every claim of the article, with where it sits (for messages and the admin page).
export function claimsOf(c) {
  return [
    ...c.chooseA.map((x, i) => ({ where: `chooseA[${i}]`, ...x })),
    ...c.chooseB.map((x, i) => ({ where: `chooseB[${i}]`, ...x })),
    ...c.rounds.map((r, i) => ({ where: `rounds[${i}]`, text: r.text, sources: r.sources })),
  ];
}

// The sources an article cites, in the order they first appear, numbered for
// the page: [{ ref: 'a:e1', n: 1, product, source }].
export function citedSources(c, verdicts) {
  const seen = new Map();
  for (const claim of claimsOf(c)) {
    for (const ref of claim.sources) {
      if (seen.has(ref)) continue;
      const r = parseRef(ref);
      const v = r && verdicts[c[r.side]];
      const source = v?.sources.find((s) => s.id === r.id);
      if (source) seen.set(ref, { ref, n: seen.size + 1, product: v.productName, source });
    }
  }
  return [...seen.values()];
}
