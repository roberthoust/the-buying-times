// Addresses that work but aren't in the sitemap. Vercel answers 404 for any
// address without a file, so the build (scripts/prerender.js) writes one for
// each of these. Built from the published data, so a new article or verdict
// needs no change here.
import { getAllVerdicts, getLegacySlugs, getVerdict, getVerdictsIn, redirectFor } from './verdicts';
import { getAllComparisons } from './comparisons';
import { getProblems } from './problems';
import { SUBCATEGORIES, CATEGORIES } from './site';

const oldReviews = getLegacySlugs().filter((slug) => !getVerdict(slug));

// Pages with a notice and noindex: old reviews being rebuilt, and categories without a verdict yet.
export const unlistedPages = () => [
  ...oldReviews.filter((slug) => !redirectFor(slug)).map((slug) => `/reviews/${slug}`),
  ...Object.keys(CATEGORIES).filter((c) => !getVerdictsIn(c).length).map((c) => `/category/${c}`),
  ...SUBCATEGORIES.filter(({ category, sub }) => !getVerdictsIn(category, sub).length).map(({ category, sub }) => `/category/${category}/${sub}`),
];

// Addresses that lead to another page: [from, to].
export const unlistedRedirects = () => [
  // A comparison written the other way round.
  ...getAllComparisons().map((c) => [`/compare/${c.b}-vs-${c.a}`, `/compare/${c.slug}`]),
  // A reviewed product without a "common problems" article.
  ...getAllVerdicts().filter((v) => !getProblems(v.slug)).map((v) => [`/problems/${v.slug}`, `/reviews/${v.slug}`]),
  // Old reviews of retired or replaced products (also a 301 in vercel.json, which comes first).
  ...oldReviews.filter((slug) => redirectFor(slug)).map((slug) => [`/reviews/${slug}`, redirectFor(slug)]),
];
