// Runs "Re-check this draft" now, instead of waiting for the scheduled run.
//   npm run recheck            -> every draft the editor asked to re-check in /admin
//   npm run recheck -- <id>    -> that draft (asked for or not)
// About $0.15-0.25 a draft. Stops once RECHECK_MAX_USD (default $2) is spent.
import { createStore } from '../pipeline/store.js';
import { processRechecks, recheckDraft } from '../pipeline/recheck.js';

try {
  process.loadEnvFile?.(new URL('../.env', import.meta.url));
} catch {
  // No .env file; use the environment as it is.
}
if (!process.env.ANTHROPIC_API_KEY) {
  console.log('Skipped: ANTHROPIC_API_KEY is not set in client/.env.');
  process.exit(0);
}
const store = createStore();
const id = process.argv[2];
if (id) {
  const r = await recheckDraft(store, id);
  console.log(r.stopped
    ? `Re-checked ${id}: $${r.costUsd.toFixed(2)}. Stopped: ${r.stopped}`
    : `Re-checked ${id}: $${r.costUsd.toFixed(2)}, ${r.autoFixed} fixed, ${r.removed} removed (couldn’t confirm), ${r.draft.factCheck.issues.filter((i) => i.severity === 'error').length} expert scores left for the editor.`);
} else {
  const { results, spentUsd } = await processRechecks(store, { maxUsd: Number(process.env.RECHECK_MAX_USD || 2), log: console.log });
  if (!results.length) console.log('No drafts are waiting for a re-check.');
  console.log(`Spent $${spentUsd.toFixed(2)}.`);
}
