// Check that products have enough expert reviews before adding them to the
// research queue. Search only, a few cents each:
//   npm run scout -- "Dyson V15 Detect" "Shark Stratos Upright AZ3002"
import { scout } from '../pipeline/scout.js';

try {
  process.loadEnvFile?.(new URL('../.env', import.meta.url));
} catch {
  // No .env file; use the environment as it is.
}

const names = process.argv.slice(2).filter(Boolean);
if (!names.length) {
  console.error('Usage: npm run scout -- "<product name>" ["<another>" ...]');
  process.exit(1);
}
if (!process.env.ANTHROPIC_API_KEY) {
  console.error('ANTHROPIC_API_KEY is not set. Add it to client/.env (see .env.example).');
  process.exit(1);
}

let total = 0;
for (const name of names) {
  try {
    const r = await scout(name);
    total += r.costUsd;
    console.log(`\n${r.ok ? 'OK  ' : 'SKIP'} ${name}: ${r.reviews.length} expert reviews (need ${r.needed})`);
    for (const x of r.reviews) console.log(`     ${x.outlet}: ${x.url}`);
    if (r.otherSites.length) console.log(`     other sites, not counted: ${r.otherSites.join(', ')}`);
    if (r.notUsed.length) console.log(`     not usable: ${r.notUsed.join(', ')}`);
    if (r.newerModel) console.log(`     newer model: ${r.newerModel}`);
    if (r.note) console.log(`     note: ${r.note}`);
  } catch (err) {
    console.log(`\nERR  ${name}: ${err.message}`);
  }
}
console.log(`\nCost: $${total.toFixed(3)}`);
