// Turns the next products in the "To research" queue into verdict drafts.
//   npm run queue   -> up to QUEUE_BATCH products (default 2)
// Stops early once the run has spent QUEUE_MAX_USD (default $5).
// Meant to run on a local schedule (npm run schedule:install).
// Drafts still need approval in /admin; nothing is published here.
import { runPipeline } from '../pipeline/run.js';
import { createStore } from '../pipeline/store.js';
import { processQueue } from '../pipeline/queue.js';
import { processRechecks } from '../pipeline/recheck.js';

try {
  process.loadEnvFile?.(new URL('../.env', import.meta.url));
} catch {
  // No .env file; use the environment as it is.
}
// YouTube searches are cached here so retries don't spend search quota.
process.env.YOUTUBE_CACHE_DIR ||= new URL('../.cache/youtube', import.meta.url).pathname;
// Each paid step is saved here for up to 2 days, so a crashed run resumes.
process.env.RUN_CACHE_DIR ||= new URL('../.cache/runs', import.meta.url).pathname;

const log = (m) => console.log(`[${new Date().toISOString()}] ${m}`);

const missing = ['ANTHROPIC_API_KEY', 'GITHUB_TOKEN'].filter((k) => !process.env[k]);
if (missing.length) {
  log(`Skipped: ${missing.join(' and ')} not set in client/.env.`);
  process.exit(0);
}

const batch = Number(process.env.QUEUE_BATCH || 2);
const maxUsd = Number(process.env.QUEUE_MAX_USD || 5);
// Re-checks asked for in /admin go first: they are cheap and were asked for directly.
const rechecks = await processRechecks(createStore(), { maxUsd: Math.min(2, maxUsd), log });
const { results, spentUsd } = await processQueue(createStore(), runPipeline, { batch, maxUsd: maxUsd - rechecks.spentUsd, log });

if (!results.length && !rechecks.results.length) log('Queue is empty. Nothing to do.');
for (const r of results) {
  log(r.ok
    ? `Draft ready: ${r.name} -> ${r.draftId} ($${r.costUsd.toFixed(2)}, ${r.gateReady ? 'meets the publish gate' : 'does not meet the publish gate yet'})`
    : r.waiting ? `Waiting: ${r.name}: ${r.error}` : `Failed: ${r.name}: ${r.error}`);
}
log(`Run finished. Spent $${(spentUsd + rechecks.spentUsd).toFixed(2)}.`);
