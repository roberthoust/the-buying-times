// The "To research" queue: products the editor wants verdict drafts for.
// The editor adds products in /admin; a scheduled job on the editor's Mac
// (scripts/runQueue.js) turns the next ones into drafts. Approving a draft
// stays a manual step in /admin.
import { randomUUID } from 'node:crypto';

const ASIN = /^[A-Z0-9]{10}$/;
export const MAX_QUEUE = 50;

export function validateItem({ name, asin, note }) {
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanAsin = typeof asin === 'string' ? asin.trim().toUpperCase() : '';
  if (cleanName.length < 3 || cleanName.length > 120) throw Object.assign(new Error('Product name must be 3 to 120 characters.'), { status: 400 });
  if (!ASIN.test(cleanAsin)) throw Object.assign(new Error('ASIN must be 10 letters or numbers (from the Amazon product page).'), { status: 400 });
  return { name: cleanName, asin: cleanAsin, note: typeof note === 'string' ? note.trim().slice(0, 300) : '' };
}

export async function addToQueue(store, input, { now = new Date() } = {}) {
  const item = validateItem(input);
  const queue = await store.getQueue();
  if (queue.some((q) => q.asin === item.asin && ['queued', 'running'].includes(q.status))) {
    throw Object.assign(new Error('That product is already in the queue.'), { status: 409 });
  }
  if (queue.filter((q) => q.status === 'queued').length >= MAX_QUEUE) {
    throw Object.assign(new Error(`The queue is full (${MAX_QUEUE} products).`), { status: 409 });
  }
  const entry = { id: randomUUID(), ...item, status: 'queued', addedAt: now.toISOString() };
  await store.saveQueue([...queue, entry]);
  return entry;
}

export async function removeFromQueue(store, id) {
  const queue = await store.getQueue();
  const item = queue.find((q) => q.id === id);
  if (!item) throw Object.assign(new Error('Not in the queue.'), { status: 404 });
  if (item.status === 'running') throw Object.assign(new Error('That product is being researched right now.'), { status: 409 });
  await store.saveQueue(queue.filter((q) => q.id !== id));
}

async function update(store, id, changes) {
  const queue = await store.getQueue();
  await store.saveQueue(queue.map((q) => (q.id === id ? { ...q, ...changes } : q)));
}

// Runs up to `batch` queued products, oldest first, and stops early once the
// run has spent `maxUsd`. Returns a summary for the log.
export async function processQueue(store, runPipeline, { batch = 2, maxUsd = 5, now = () => new Date(), log = () => {}, pipelineOptions = {} } = {}) {
  const results = [];
  let spent = 0;
  const next = (await store.getQueue()).filter((q) => q.status === 'queued').sort((a, b) => a.addedAt.localeCompare(b.addedAt));
  for (const item of next.slice(0, batch)) {
    if (spent >= maxUsd) {
      log(`Spending cap of $${maxUsd} reached; ${item.name} waits for the next run.`);
      break;
    }
    await update(store, item.id, { status: 'running', startedAt: now().toISOString() });
    log(`Researching ${item.name} (${item.asin})...`);
    try {
      const draft = await runPipeline({ name: item.name, asin: item.asin }, { ...pipelineOptions, log });
      await store.saveDraft(draft);
      spent += draft.cost.totalUsd;
      await update(store, item.id, { status: 'done', finishedAt: now().toISOString(), draftId: draft.id, costUsd: draft.cost.totalUsd, gateReady: draft.gate.ready });
      results.push({ name: item.name, ok: true, draftId: draft.id, costUsd: draft.cost.totalUsd, gateReady: draft.gate.ready });
    } catch (err) {
      await update(store, item.id, { status: 'failed', finishedAt: now().toISOString(), error: String(err.message).slice(0, 300) });
      results.push({ name: item.name, ok: false, error: err.message });
    }
  }
  return { results, spentUsd: Math.round(spent * 100) / 100 };
}
