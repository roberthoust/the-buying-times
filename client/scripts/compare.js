// Write a comparison article from two published verdicts:
//   npm run compare -- apple-airpods-pro-3 sony-wh-1000xm5
// Uses the verdicts live on the site (so both must be approved first), saves
// the article as a draft, and prints what it cost. Approve it in /admin, under
// Comparisons.
import { writeComparison } from '../pipeline/compare.js';
import { createStore } from '../pipeline/store.js';

try {
  process.loadEnvFile?.(new URL('../.env', import.meta.url));
} catch {
  // No .env file; use the environment as it is.
}

const [aSlug, bSlug] = process.argv.slice(2);
if (!aSlug || !bSlug) {
  console.error('Usage: npm run compare -- <verdict-slug-a> <verdict-slug-b>');
  process.exit(1);
}
if (!process.env.ANTHROPIC_API_KEY) {
  console.error('ANTHROPIC_API_KEY is not set. Add it to client/.env (see .env.example).');
  process.exit(1);
}

const store = createStore();
const [a, b] = await Promise.all([store.getPublished(aSlug), store.getPublished(bSlug)]);
for (const [slug, v] of [[aSlug, a], [bSlug, b]]) {
  if (!v) {
    console.error(`No published verdict "${slug}". Use the slug from the page address, /reviews/<slug>.`);
    process.exit(1);
  }
}

try {
  console.log(`Writing ${a.productName} vs ${b.productName}...`);
  const draft = await writeComparison(a, b);
  await store.saveComparison(draft);
  console.log(`\nDraft saved (${store.kind}): ${draft.id}`);
  console.log(`Headline: ${draft.comparison.headline}`);
  console.log(`Winner: ${draft.comparison.winner === 'depends' ? 'depends on the buyer' : draft.comparison.winner === 'a' ? a.productName : b.productName}`);
  if (draft.problems.length) console.log(`Needs fixing before it can publish:\n  - ${draft.problems.join('\n  - ')}`);
  else console.log('Ready for review in /admin, under Comparisons.');
  console.log(`\nCost: $${draft.cost.totalUsd.toFixed(2)}`);
} catch (err) {
  console.error(`\nStopped: ${err.message}`);
  process.exit(1);
}
