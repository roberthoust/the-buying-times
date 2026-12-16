import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STALE_MS, addToQueue, processQueue, removeFromQueue, validateItem } from '../pipeline/queue.js';
import { memoryStore } from './fakes.js';

function queueStore() {
  const store = memoryStore();
  let queue = [];
  store.getQueue = async () => structuredClone(queue);
  store.saveQueue = async (q) => { queue = structuredClone(q); };
  return store;
}

const fakeDraft = (product, usd) => ({ id: `${product.asin.toLowerCase()}-1`, cost: { totalUsd: usd }, gate: { ready: false }, verdict: { productName: product.name } });

test('queue: validates name and ASIN, rejects duplicates', async () => {
  assert.throws(() => validateItem({ name: 'JBL Flip 6', asin: 'nope' }), /ASIN/);
  assert.equal(validateItem({ name: ' JBL Flip 6 ', asin: 'b09gjvtrnz' }).asin, 'B09GJVTRNZ');
  const store = queueStore();
  await addToQueue(store, { name: 'JBL Flip 6', asin: 'B09GJVTRNZ' });
  await assert.rejects(addToQueue(store, { name: 'JBL Flip 6 again', asin: 'B09GJVTRNZ' }), /already in the queue/);
});

test('queue: runs oldest first, up to the batch size, and records results', async () => {
  const store = queueStore();
  const t = (n) => ({ now: new Date(Date.UTC(2026, 11, 16, 0, n)) });
  await addToQueue(store, { name: 'Second', asin: 'B000000002' }, t(2));
  await addToQueue(store, { name: 'First', asin: 'B000000001' }, t(1));
  await addToQueue(store, { name: 'Third', asin: 'B000000003' }, t(3));
  const ran = [];
  const { results, spentUsd } = await processQueue(store, async (p) => { ran.push(p.name); return fakeDraft(p, 1.25); }, { batch: 2 });
  assert.deepEqual(ran, ['First', 'Second']);
  assert.equal(spentUsd, 2.5);
  assert.equal(results.length, 2);
  const q = await store.getQueue();
  assert.deepEqual(q.map((x) => x.status).sort(), ['done', 'done', 'queued']);
  assert.equal(store.drafts.size, 2);
});

test('queue: stops at the spending cap and marks failures', async () => {
  const store = queueStore();
  for (let i = 1; i <= 3; i++) await addToQueue(store, { name: `Product ${i}`, asin: `B00000000${i}` }, { now: new Date(Date.UTC(2026, 0, 1, 0, i)) });
  let n = 0;
  const run = async (p) => {
    n++;
    if (n === 2) throw new Error('YouTube API failed: 403');
    return fakeDraft(p, 6);
  };
  const { results } = await processQueue(store, run, { batch: 3, maxUsd: 5 });
  // First run spends $6, which is over the $5 cap, so the run stops there.
  assert.equal(results.length, 1);
  const q = await store.getQueue();
  assert.equal(q.filter((x) => x.status === 'queued').length, 2);

  const second = await processQueue(store, run, { batch: 1 });
  assert.equal(second.results[0].ok, false);
  assert.equal((await store.getQueue()).find((x) => x.name === 'Product 2').status, 'failed');
});

test('queue: skips a product that would pass the cap, and re-queues items stuck as running', async () => {
  const store = queueStore();
  for (let i = 1; i <= 3; i++) await addToQueue(store, { name: `Product ${i}`, asin: `B00000000${i}` }, { now: new Date(Date.UTC(2026, 0, 1, 0, i)) });
  // $3 per product with a $5 cap: the second would reach about $6, so it waits.
  const { results } = await processQueue(store, async (p) => fakeDraft(p, 3), { batch: 3, maxUsd: 5 });
  assert.equal(results.length, 1);

  const q = await store.getQueue();
  q[1] = { ...q[1], status: 'running', startedAt: new Date(Date.now() - STALE_MS - 60000).toISOString() };
  await store.saveQueue(q);
  const again = await processQueue(store, async (p) => fakeDraft(p, 1), { batch: 1 });
  assert.equal(again.results[0].name, 'Product 2');
});

test('queue: remove', async () => {
  const store = queueStore();
  const item = await addToQueue(store, { name: 'JBL Flip 6', asin: 'B09GJVTRNZ' });
  assert.deepEqual(await removeFromQueue(store, item.id), { removed: 1 });
  assert.equal((await store.getQueue()).length, 0);
  assert.deepEqual(await removeFromQueue(store, item.id), { removed: 0 }, 'a second dismiss is not an error');
});

test('queue: an optional slug rebuilds an existing page under its own address', async () => {
  assert.equal(validateItem({ name: 'JBL Charge 5', asin: 'B08X4YMTPM', slug: 'jbl-charge-5' }).slug, 'jbl-charge-5');
  assert.equal(validateItem({ name: 'JBL Charge 5', asin: 'B08X4YMTPM' }).slug, undefined);
  assert.throws(() => validateItem({ name: 'JBL Charge 5', asin: 'B08X4YMTPM', slug: '../main' }), /Slug/);
});

test('queue: a used-up YouTube quota puts the product back and stops the run', async () => {
  const store = queueStore();
  const t = (n) => ({ now: new Date(Date.UTC(2026, 11, 16, 0, n)) });
  await addToQueue(store, { name: 'First', asin: 'B000000001' }, t(1));
  await addToQueue(store, { name: 'Second', asin: 'B000000002' }, t(2));
  const quota = Object.assign(new Error('YouTube’s daily limit is used up (it resets at midnight Pacific). The product waits for the next run.'), { name: 'YouTubeQuotaError' });
  const ran = [];
  const { results, spentUsd } = await processQueue(store, async (p) => { ran.push(p.name); throw quota; }, { batch: 2 });
  assert.deepEqual(ran, ['First']); // Second isn't tried: it would hit the same limit
  assert.equal(spentUsd, 0);
  assert.equal(results[0].waiting, true);
  const q = await store.getQueue();
  assert.deepEqual(q.map((x) => x.status), ['queued', 'queued']);
  assert.match(q[0].note, /daily limit/);
});
