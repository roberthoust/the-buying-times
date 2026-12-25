// Rank how well each reviewed product fits each use, for the "best for a use"
// pages and the product finder:
//   npm run best-uses -- headphones          one product type
//   npm run best-uses -- --all               every type in src/data/finder.json
//   npm run best-uses -- --all --dry-run     only show what it would cost
//   npm run best-uses -- --all --max-usd 2   change the budget (default $1)
// Reads the published verdicts in src/data/verdicts (pull main first), makes
// one Claude call per type, saves each ranking as a draft and prints its cost.
// Approve or reject each one as a whole in /admin, under Best-for pages.
// Run it again for a type after a verdict of that type is published or updated:
// npm run check:verdicts lists the rankings that are out of date.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { estimateUsd, rankingPrompt, writeUseFit } from '../pipeline/bestUses.js';
import { createStore } from '../pipeline/store.js';

try {
  process.loadEnvFile?.(new URL('../.env', import.meta.url));
} catch {
  // No .env file; use the environment as it is.
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const finder = JSON.parse(readFileSync(path.join(root, 'src/data/finder.json'), 'utf8'));
const verdictDir = path.join(root, 'src/data/verdicts');
const verdicts = readdirSync(verdictDir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(path.join(verdictDir, f), 'utf8')));

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const budgetAt = args.indexOf('--max-usd');
const budget = budgetAt >= 0 ? Number(args[budgetAt + 1]) : 1;
const known = Object.keys(finder).filter((k) => !k.startsWith('_'));
const types = args.includes('--all') ? known : args.filter((a, i) => !a.startsWith('--') && i !== budgetAt + 1);
if (!types.length || !Number.isFinite(budget)) {
  console.error(`Usage: npm run best-uses -- <type> [<type>...] | --all [--dry-run] [--max-usd 1]\nTypes: ${known.join(', ')}`);
  process.exit(1);
}
for (const t of types) {
  if (!finder[t]) {
    console.error(`"${t}" has no list of uses in src/data/finder.json. Types: ${known.join(', ')}`);
    process.exit(1);
  }
}
if (!dryRun && !process.env.ANTHROPIC_API_KEY) {
  console.error('ANTHROPIC_API_KEY is not set. Add it to client/.env (see .env.example).');
  process.exit(1);
}

const store = createStore();
// An approved verdict that isn't live yet counts too: its ranking has to be
// ready before it can go live (pipeline/dependents.js).
for (const { kind, slug } of await store.listOutbox()) {
  if (kind !== 'verdict') continue;
  const v = await store.getPublished(slug);
  const at = verdicts.findIndex((x) => x.slug === slug);
  if (at >= 0) verdicts[at] = v; else verdicts.push(v);
}
let spent = 0;
for (const type of types) {
  const list = verdicts.filter((v) => v.subcategory === type);
  const uses = finder[type].uses;
  if (list.length < 2) {
    console.log(`Skipped ${type}: ${list.length} published verdict.`);
    continue;
  }
  const estimate = estimateUsd(rankingPrompt(type, uses, list), { products: list.length, uses: uses.length });
  console.log(`${type}: ${list.length} products x ${uses.length} uses, about $${estimate.toFixed(2)}`);
  if (dryRun) {
    spent += estimate;
    continue;
  }
  if (spent + estimate > budget) {
    console.error(`\nStopped before ${type}: it would take the run past $${budget.toFixed(2)} (spent $${spent.toFixed(2)} so far). Use --max-usd to allow more.`);
    process.exit(2);
  }
  try {
    const draft = await writeUseFit(type, uses, verdicts);
    spent += draft.cost.totalUsd;
    await store.saveUseFit(draft);
    const tokens = draft.cost.entries.reduce((s, e) => ({ in: s.in + e.inputTokens, out: s.out + e.outputTokens }), { in: 0, out: 0 });
    console.log(`  Draft saved (${store.kind}): ${draft.id}. ${tokens.in} tokens in, ${tokens.out} out, $${draft.cost.totalUsd.toFixed(2)}`);
    for (const u of uses) {
      const ranked = [...draft.useFit.uses[u.id] || []].sort((a, b) => b.fit - a.fit);
      console.log(`  ${u.id}: ${ranked.map((r) => `${r.slug} ${r.fit}`).join(', ')}`);
    }
    if (draft.issues.length) console.log(`  Needs fixing before it can publish:\n    - ${draft.issues.join('\n    - ')}`);
  } catch (err) {
    console.error(`\nStopped at ${type}: ${err.message}`);
    process.exit(1);
  }
}
console.log(`\n${dryRun ? 'Estimated' : 'Spent'}: $${spent.toFixed(2)}${dryRun ? '' : '. Approve or reject each ranking in /admin, under Best-for pages.'}`);
