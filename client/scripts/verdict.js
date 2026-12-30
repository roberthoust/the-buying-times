// Make a verdict draft for one product:
//   npm run verdict -- "JBL Flip 6" --asin B09GJVTRNZ
// Runs on your computer (the full run takes several minutes, longer than a
// Vercel function may run). It reads keys from client/.env, saves the draft,
// and prints what it cost. Review and approve it at /admin.
import { parseArgs } from 'node:util';
import { runPipeline } from '../pipeline/run.js';
import { createStore } from '../pipeline/store.js';

try {
  process.loadEnvFile?.(new URL('../.env', import.meta.url));
} catch {
  // No .env file; use the environment as it is.
}
// YouTube searches are cached here so retries don't spend search quota.
process.env.YOUTUBE_CACHE_DIR ||= new URL('../.cache/youtube', import.meta.url).pathname;
// Each paid step is saved here for up to 2 days, so a crashed run resumes.
process.env.RUN_CACHE_DIR ||= new URL('../.cache/runs', import.meta.url).pathname;

const { values, positionals } = parseArgs({ allowPositionals: true, options: { asin: { type: 'string' }, slug: { type: 'string' } } });
const name = positionals.join(' ').trim();
if (!name) {
  console.error('Usage: npm run verdict -- "Product name" [--asin B0XXXXXXX] [--slug my-slug]');
  process.exit(1);
}
if (values.asin && !/^[A-Z0-9]{10}$/.test(values.asin)) {
  console.error('--asin must be the 10-character code from the Amazon product page, e.g. B09GJVTRNZ.');
  process.exit(1);
}
if (!process.env.ANTHROPIC_API_KEY) {
  console.error('ANTHROPIC_API_KEY is not set. Add it to client/.env (see .env.example).');
  process.exit(1);
}

const store = createStore();
let draft;
try {
  draft = await runPipeline({ name, asin: values.asin, slug: values.slug }, { log: (m) => console.log(m) });
} catch (err) {
  console.error(`\nStopped: ${err.message}`);
  if (err.cost) console.error(`Spent before stopping: $${err.cost.totalUsd.toFixed(2)}`);
  process.exit(1);
}
await store.saveDraft(draft);

console.log(`\nDraft saved (${store.kind}): ${draft.id}`);
console.log(`Experts: ${draft.gate.expertCount}, owner opinions: ${draft.gate.ownerCount}, score: ${draft.gate.score ?? 'none'} ${draft.gate.label ?? ''}`);
console.log(draft.gate.ready ? 'Ready for review and approval.' : `Not publishable yet:\n- ${draft.gate.reasons.join('\n- ')}`);
for (const note of draft.notes) console.log(`Note: ${note}`);
console.log(`\nCost: $${draft.cost.totalUsd.toFixed(2)}`);
for (const e of draft.cost.entries) console.log(`  ${e.step.padEnd(28)} ${e.model.padEnd(18)} $${e.usd.toFixed(4)}`);
