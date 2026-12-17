// Write a "common problems" article from one published verdict:
//   npm run problems -- sony-wh-1000xm6
// Uses the verdict live on the site, saves the article as a draft, and prints
// what it cost. Approve it in /admin, under Problem pages. A verdict without
// enough evidence (the publish gate's minimums, and at least 3 complaints or
// problems listed) is skipped before any API call.
import { writeProblems } from '../pipeline/problems.js';
import { problemsGate } from '../src/lib/problemSchema.js';
import { createStore } from '../pipeline/store.js';

try {
  process.loadEnvFile?.(new URL('../.env', import.meta.url));
} catch {
  // No .env file; use the environment as it is.
}

const [slug] = process.argv.slice(2);
if (!slug) {
  console.error('Usage: npm run problems -- <verdict-slug>');
  process.exit(1);
}

const store = createStore();
const v = await store.getPublished(slug);
if (!v) {
  console.error(`No published verdict "${slug}". Use the slug from the page address, /reviews/<slug>.`);
  process.exit(1);
}
const reasons = problemsGate(v);
if (reasons.length) {
  console.error(`Skipped ${v.productName}: ${reasons.join('; ')}.`);
  process.exit(2);
}
if (!process.env.ANTHROPIC_API_KEY) {
  console.error('ANTHROPIC_API_KEY is not set. Add it to client/.env (see .env.example).');
  process.exit(1);
}

try {
  console.log(`Writing ${v.productName} problems...`);
  const draft = await writeProblems(v);
  await store.saveProblems(draft);
  console.log(`\nDraft saved (${store.kind}): ${draft.id}`);
  console.log(`Headline: ${draft.problems.headline}`);
  console.log(`Problems: ${draft.problems.problems.map((x) => x.heading).join(', ')}`);
  if (draft.issues.length) console.log(`Needs fixing before it can publish:\n  - ${draft.issues.join('\n  - ')}`);
  else console.log('Ready for review in /admin, under Problem pages.');
  console.log(`\nCost: $${draft.cost.totalUsd.toFixed(2)}`);
} catch (err) {
  console.error(`\nStopped: ${err.message}`);
  process.exit(1);
}
