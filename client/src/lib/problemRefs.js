// Helpers for "common problems" articles that the site's pages use.
// Kept apart from problemSchema.js so the pages don't load zod.

// Every claim of the article that cites sources, with where it sits.
export function claimsOfProblems(p) {
  return [
    ...p.problems.map((x, i) => ({ where: `problems[${i}]`, text: x.text, sources: x.sources })),
  ];
}

// The sources an article cites, in the order they first appear, numbered for
// the page: [{ id: 'o1', n: 1, source }].
export function citedProblemSources(p, verdict) {
  const seen = new Map();
  for (const claim of claimsOfProblems(p)) {
    for (const id of claim.sources) {
      if (seen.has(id)) continue;
      const source = verdict?.sources.find((s) => s.id === id);
      if (source) seen.set(id, { id, n: seen.size + 1, source });
    }
  }
  return [...seen.values()];
}

// What experts said about a problem, in words for the page.
export const EXPERTS_SAW = {
  yes: 'Experts noted it too',
  mixed: 'Experts are split',
  no: 'Experts did not report it',
  'not-covered': 'Expert reviews don’t cover it',
};
