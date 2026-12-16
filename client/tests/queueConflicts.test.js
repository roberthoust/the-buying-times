import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, isShaConflict } from '../pipeline/store.js';
import { addToQueue, removeFromQueue } from '../pipeline/queue.js';

// A fake GitHub contents API for one repo: each save needs the file's current
// sha, like the real one. lagNextReads(N) makes the next N reads return the
// previous version (GitHub can do that right after a save).
function fakeGitHub() {
  let staleReads = 0;
  const files = new Map(); // path -> [{ sha, content }], newest last
  let n = 0;
  const calls = { puts: 0, conflicts: 0 };
  const fetchImpl = async (url, init = {}) => {
    const filePath = decodeURIComponent(new URL(url).pathname.split('/contents/')[1]);
    const versions = files.get(filePath) || [];
    const reply = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) });
    if ((init.method || 'GET') === 'GET') {
      if (!versions.length) return reply(404, { message: 'Not Found' });
      const v = staleReads > 0 && versions.length > 1 ? (staleReads--, versions.at(-2)) : versions.at(-1);
      return reply(200, { sha: v.sha, content: v.content });
    }
    // Let other saves started at the same moment read the same version first.
    await new Promise((r) => setTimeout(r, 5));
    calls.puts++;
    const body = JSON.parse(init.body);
    const latest = files.get(filePath) || [];
    const current = latest.at(-1)?.sha;
    if (body.sha !== current) {
      calls.conflicts++;
      return reply(409, { message: `${filePath} does not match ${body.sha}` });
    }
    files.set(filePath, [...latest, { sha: `sha${++n}`, content: body.content }]);
    return reply(200, { content: { sha: `sha${n}` } });
  };
  const read = (p) => JSON.parse(Buffer.from(files.get(p).at(-1).content, 'base64').toString('utf8'));
  return { fetchImpl, calls, read, lagNextReads: (k) => { staleReads = k; } };
}

function withToken(fn) {
  return async () => {
    const before = process.env.GITHUB_TOKEN;
    process.env.GITHUB_TOKEN = 'test-token';
    try {
      await fn();
    } finally {
      if (before === undefined) delete process.env.GITHUB_TOKEN; else process.env.GITHUB_TOKEN = before;
    }
  };
}

test('queue conflicts: a save GitHub refuses (409, out-of-date read) is retried from a fresh read', withToken(async () => {
  // Right after a save, GitHub's read can still show the old file: the first try gets 409.
  const lagging = fakeGitHub();
  const store2 = createStore({ fetchImpl: lagging.fetchImpl });
  await addToQueue(store2, { name: 'Product A', asin: 'B00000000A' });
  await addToQueue(store2, { name: 'Product B', asin: 'B00000000B' });
  const q = await store2.getQueue();
  lagging.calls.conflicts = 0;
  lagging.lagNextReads(1);
  await removeFromQueue(store2, q[0].id);
  assert.ok(lagging.calls.conflicts >= 1, 'the first save was refused');
  assert.deepEqual(lagging.read('queue.json').map((x) => x.name), ['Product B']);
}));

test('queue conflicts: several dismisses at once all land, and none undoes another', withToken(async () => {
  const gh = fakeGitHub();
  const store = createStore({ fetchImpl: gh.fetchImpl });
  const items = [];
  for (let i = 0; i < 6; i++) items.push(await addToQueue(store, { name: `Product ${i}`, asin: `B00000000${i}` }));
  gh.calls.conflicts = 0;
  // Six Dismiss clicks in quick succession, plus a repeat click on the first.
  await Promise.all([...items.slice(0, 5).map((x) => removeFromQueue(store, x.id)), removeFromQueue(store, items[0].id)]);
  assert.ok(gh.calls.conflicts > 0, 'saves really did collide');
  assert.deepEqual(gh.read('queue.json').map((x) => x.name), ['Product 5']);
  // "Dismiss all" removes a list in one save.
  const more = [await addToQueue(store, { name: 'Product X', asin: 'B0000000XX' }), await addToQueue(store, { name: 'Product Y', asin: 'B0000000YY' })];
  assert.deepEqual(await removeFromQueue(store, more.map((x) => x.id)), { removed: 2 });
  assert.deepEqual(gh.read('queue.json').map((x) => x.name), ['Product 5']);
}));

test('queue conflicts: an add and a remove at the same time both land', withToken(async () => {
  const gh = fakeGitHub();
  const store = createStore({ fetchImpl: gh.fetchImpl });
  const old = await addToQueue(store, { name: 'Old', asin: 'B0000000OL' });
  await Promise.all([removeFromQueue(store, old.id), addToQueue(store, { name: 'New', asin: 'B0000000NW' })]);
  assert.deepEqual(gh.read('queue.json').map((x) => x.name), ['New']);
}));

test('queue conflicts: only sha mismatches are retried', () => {
  assert.equal(isShaConflict({ githubStatus: 409, message: 'does not match' }), true);
  assert.equal(isShaConflict({ githubStatus: 422, message: '"sha" wasn\'t supplied' }), true);
  assert.equal(isShaConflict({ githubStatus: 422, message: 'Invalid request' }), false);
  assert.equal(isShaConflict({ githubStatus: 401, message: 'Bad credentials' }), false);
});
