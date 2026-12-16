// The "To research" queue: products the editor wants verdict drafts for.
// The editor adds products in /admin; a scheduled job on the editor's Mac
// (scripts/runQueue.js) turns the next ones into drafts. Approving a draft
// stays a manual step in /admin.
import { randomUUID } from 'node:crypto';

const ASIN = /^[A-Z0-9]{10}$/;
export const MAX_QUEUE = 50;

export function validateItem({ name, asin, note, slug }) {
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanAsin = typeof asin === 'string' ? asin.trim().toUpperCase() : '';
  if (cleanName.length < 3 || cleanName.length > 120) throw Object.assign(new Error('Product name must be 3 to 120 characters.'), { status: 400 });
  if (!ASIN.test(cleanAsin)) throw Object.assign(new Error('ASIN must be 10 letters or numbers (from the Amazon product page).'), { status: 400 });
  // Optional: rebuild an existing page under its own address (keeps its URL, photo and editor notes).
  if (slug !== undefined && (typeof slug !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 80)) {
    throw Object.assign(new Error('Slug must be lowercase letters, numbers and dashes.'), { status: 400 });
  }
  return { name: cleanName, asin: cleanAsin, note: typeof note === 'string' ? note.trim().slice(0, 300) : '', ...(slug ? { slug } : {}) };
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
// A run that crashed (Mac asleep, power cut) leaves its item "running" forever.
// Anything running for longer than this goes back in the queue.
export const STALE_MS = 3 * 60 * 60 * 1000;

export async function processQueue(store, runPipeline, { batch = 2, maxUsd = 5, now = () => new Date(), log = () => {}, pipelineOptions = {} } = {}) {
  const results = [];
  let spent = 0;
  let lastCost = 0;
  let queue = await store.getQueue();
  const stale = queue.filter((q) => q.status === 'running' && now() - new Date(q.startedAt) > STALE_MS);
  if (stale.length) {
    for (const item of stale) log(`${item.name} was stuck as running; putting it back in the queue.`);
    queue = queue.map((q) => (stale.includes(q) ? { ...q, status: 'queued' } : q));
    await store.saveQueue(queue);
  }
  const next = queue.filter((q) => q.status === 'queued').sort((a, b) => a.addedAt.localeCompare(b.addedAt));
  for (const item of next.slice(0, batch)) {
    // Don't start a product that would probably push the run past the cap.
    if (spent >= maxUsd || spent + lastCost > maxUsd) {
      log(`Spending cap of $${maxUsd} would be passed; ${item.name} waits for the next run.`);
      break;
    }
    await update(store, item.id, { status: 'running', startedAt: now().toISOString() });
    log(`Researching ${item.name} (${item.asin})...`);
    try {
      const draft = await runPipeline({ name: item.name, asin: item.asin, ...(item.slug ? { slug: item.slug } : {}) }, { ...pipelineOptions, log });
      await store.saveDraft(draft);
      spent += draft.cost.totalUsd;
      lastCost = draft.cost.totalUsd;
      await update(store, item.id, { status: 'done', finishedAt: now().toISOString(), draftId: draft.id, costUsd: draft.cost.totalUsd, gateReady: draft.gate.ready });
      results.push({ name: item.name, ok: true, draftId: draft.id, costUsd: draft.cost.totalUsd, gateReady: draft.gate.ready });
    } catch (err) {
      if (err.name === 'YouTubeQuotaError') {
        // Nothing was spent and the product is fine: it waits for the next run,
        // and so does everything after it (they would hit the same limit).
        await update(store, item.id, { status: 'queued', startedAt: null, note: err.message });
        log(err.message);
        results.push({ name: item.name, ok: false, waiting: true, error: err.message });
        break;
      }
      const cost = err.cost?.totalUsd || 0; // NotEnoughSources reports what it spent
      spent += cost;
      lastCost = Math.max(lastCost, cost);
      await update(store, item.id, { status: 'failed', finishedAt: now().toISOString(), error: String(err.message).slice(0, 300), ...(cost ? { costUsd: cost } : {}) });
      results.push({ name: item.name, ok: false, error: err.message });
    }
  }
  return { results, spentUsd: Math.round(spent * 100) / 100 };
}
