import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createStore, parseOutboxName, putLiveMessage } from '../pipeline/store.js';
import { putLiveSummary, statusBadge, waitingKeys } from '../src/pages/admin/status.js';

// A fake GitHub with the two repos: the contents API (read, save, delete,
// list a folder) and the Git Data API (blobs, trees, commits, refs) the
// put-live commit uses. Every commit to the site's main is counted: each one
// is a Vercel deploy.
function fakeGitHub() {
  const repos = new Map(); // repo -> { files: Map(path -> sha), commits: [{ sha, tree: Map, message }] }
  const blobs = new Map(); // sha -> base64
  const blobSha = (b64) => createHash('sha1').update(b64).digest('hex');
  const repo = (name) => {
    if (!repos.has(name)) repos.set(name, { head: { sha: 'c0', tree: new Map(), message: 'start' }, commits: [] });
    return repos.get(name);
  };
  const trees = new Map(); // tree sha -> Map
  const treeSha = (m) => createHash('sha1').update(JSON.stringify([...m].sort())).digest('hex');
  const commitTo = (r, tree, message) => {
    const sha = `c${r.commits.length + 1}-${treeSha(tree).slice(0, 6)}`;
    r.commits.push({ sha, tree, message });
    r.head = { sha, tree, message };
    return sha;
  };
  let moveMainOnce = false;
  const fetchImpl = async (url, init = {}) => {
    const method = init.method || 'GET';
    const body = init.body ? JSON.parse(init.body) : null;
    const reply = (status, data) => ({ ok: status < 400, status, json: async () => data, text: async () => JSON.stringify(data) });
    const m = new URL(url).pathname.match(/^\/repos\/([^/]+\/[^/]+)\/(.*)$/);
    const r = repo(m[1]);
    const rest = decodeURIComponent(m[2]);
    if (rest.startsWith('contents/')) {
      const p = rest.slice('contents/'.length);
      const tree = r.head.tree;
      if (method === 'GET') {
        if (tree.has(p)) return reply(200, { sha: tree.get(p), content: blobs.get(tree.get(p)) });
        const inDir = [...tree.keys()].filter((k) => k.startsWith(`${p}/`) && !k.slice(p.length + 1).includes('/'));
        return inDir.length ? reply(200, inDir.map((k) => ({ name: k.split('/').pop(), path: k, sha: tree.get(k) }))) : reply(404, { message: 'Not Found' });
      }
      if ((tree.get(p) || undefined) !== body.sha) return reply(409, { message: `${p} does not match ${body.sha}` });
      const next = new Map(tree);
      if (method === 'DELETE') next.delete(p);
      else {
        blobs.set(blobSha(body.content), body.content);
        next.set(p, blobSha(body.content));
      }
      commitTo(r, next, body.message);
      return reply(200, { content: { sha: next.get(p) } });
    }
    if (rest.startsWith('git/blobs/')) return reply(200, { sha: rest.slice(10), content: `${blobs.get(rest.slice(10))}\n` });
    if (rest === 'git/blobs') {
      blobs.set(blobSha(body.content), body.content);
      return reply(201, { sha: blobSha(body.content) });
    }
    if (rest === `git/ref/heads/main`) {
      if (moveMainOnce) { // someone merges a PR right after we read main
        moveMainOnce = false;
        const sha = r.head.sha;
        const next = new Map(r.head.tree).set('client/src/App.jsx', blobSha('bWVyZ2Vk'));
        blobs.set(blobSha('bWVyZ2Vk'), 'bWVyZ2Vk');
        commitTo(r, next, 'Merge pull request');
        return reply(200, { object: { sha } });
      }
      return reply(200, { object: { sha: r.head.sha } });
    }
    if (rest.startsWith('git/commits/')) {
      const sha = rest.slice(12);
      const c = sha === r.head.sha ? r.head : r.commits.find((x) => x.sha === sha) || r.head;
      const t = treeSha(c.tree);
      trees.set(t, c.tree);
      return reply(200, { sha, tree: { sha: t } });
    }
    if (rest === 'git/trees') {
      const next = new Map(trees.get(body.base_tree));
      for (const e of body.tree) next.set(e.path, e.sha);
      const t = treeSha(next);
      trees.set(t, next);
      return reply(201, { sha: t });
    }
    if (rest === 'git/commits') {
      const sha = `pending-${body.tree.slice(0, 6)}-${body.parents[0]}`;
      r.pending = { sha, tree: trees.get(body.tree), message: body.message, parent: body.parents[0] };
      return reply(201, { sha });
    }
    if (rest === 'git/refs/heads/main') {
      if (r.pending?.sha !== body.sha) return reply(422, { message: 'Unknown commit' });
      if (r.pending.parent !== r.head.sha) return reply(422, { message: 'Update is not a fast forward' });
      commitTo(r, r.pending.tree, r.pending.message);
      return reply(200, { object: { sha: r.head.sha } });
    }
    throw new Error(`fake GitHub: unexpected ${method} ${rest}`);
  };
  const file = (name, p) => {
    const sha = repo(name).head.tree.get(p);
    return sha ? Buffer.from(blobs.get(sha), 'base64') : null;
  };
  return { fetchImpl, repo, file, json: (name, p) => JSON.parse(file(name, p).toString('utf8')), moveMainNextRead: () => { moveMainOnce = true; } };
}

const SITE = 'roberthoust/the-buying-times';
const DRAFTS = 'roberthoust/buying-verdict-drafts';

function withToken(fn) {
  return async () => {
    const before = { t: process.env.GITHUB_TOKEN, d: process.env.DRAFTS_REPO, s: process.env.SITE_REPO };
    process.env.GITHUB_TOKEN = 'test-token';
    process.env.DRAFTS_REPO = DRAFTS;
    process.env.SITE_REPO = SITE;
    try {
      await fn();
    } finally {
      for (const [k, v] of [['GITHUB_TOKEN', before.t], ['DRAFTS_REPO', before.d], ['SITE_REPO', before.s]]) {
        if (v === undefined) delete process.env[k]; else process.env[k] = v;
      }
    }
  };
}

test('put live: approvals wait in the outbox and go to the site in ONE commit', withToken(async () => {
  const gh = fakeGitHub();
  const store = createStore({ fetchImpl: gh.fetchImpl });
  const photo = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]);

  await store.publishImage('acme-speaker-2', photo);
  await store.publishVerdict({ slug: 'acme-speaker-2', productName: 'Acme Speaker 2', score: 7.1 });
  await store.publishProblems({ slug: 'acme-speaker-2', problems: [] });
  await store.publishComparison({ slug: 'acme-speaker-2-vs-acme-speaker-1', a: 'acme-speaker-2', b: 'acme-speaker-1' });

  // Nothing on the site yet: approving made no commit to main.
  assert.equal(gh.repo(SITE).commits.length, 0);
  assert.equal(gh.file(SITE, 'client/src/data/verdicts/acme-speaker-2.json'), null);
  // ...but the next approval step already sees the approved verdict (a comparison checks it).
  assert.equal((await store.getPublished('acme-speaker-2')).score, 7.1);
  assert.deepEqual((await store.listOutbox()).map((i) => `${i.kind}:${i.slug}`).sort(), [
    'comparison:acme-speaker-2-vs-acme-speaker-1', 'photo:acme-speaker-2', 'problems:acme-speaker-2', 'verdict:acme-speaker-2',
  ]);

  const result = await store.putLive();
  assert.equal(result.committed, true);
  assert.equal(result.items.length, 4);
  const site = gh.repo(SITE);
  assert.equal(site.commits.length, 1, 'one commit, so one deploy');
  assert.match(site.head.message, /^Put live: 1 photo, 1 verdict, 1 problems page, 1 comparison/);
  assert.deepEqual(gh.file(SITE, 'client/public/images/reviews/acme-speaker-2/cover.jpg'), photo);
  assert.equal(gh.json(SITE, 'client/src/data/verdicts/acme-speaker-2.json').score, 7.1);
  assert.ok(gh.file(SITE, 'client/src/data/problems/acme-speaker-2.json'));
  assert.ok(gh.file(SITE, 'client/src/data/comparisons/acme-speaker-2-vs-acme-speaker-1.json'));

  // The outbox is empty and the live version is read from the site now.
  assert.deepEqual(await store.listOutbox(), []);
  assert.equal((await store.getPublished('acme-speaker-2')).score, 7.1);
  assert.equal((await store.getPutLiveReport()).committed, true);

  // Nothing waiting: no commit at all.
  assert.equal((await store.putLive()).committed, false);
  assert.equal(site.commits.length, 1);
}));

test('put live: if main moves (a PR merge) mid-way, the commit is rebuilt on the new tip and keeps the merge', withToken(async () => {
  const gh = fakeGitHub();
  const store = createStore({ fetchImpl: gh.fetchImpl });
  await store.publishVerdict({ slug: 'acme-speaker-2', productName: 'Acme Speaker 2', score: 7.1 });
  gh.moveMainNextRead();
  const result = await store.putLive();
  assert.equal(result.committed, true);
  const site = gh.repo(SITE);
  assert.deepEqual(site.commits.map((c) => c.message.split('\n')[0]), ['Merge pull request', 'Put live: 1 verdict']);
  assert.ok(gh.file(SITE, 'client/src/App.jsx'), 'the merged change is kept');
  assert.ok(gh.file(SITE, 'client/src/data/verdicts/acme-speaker-2.json'));
}));

test('put live: an item approved again while it runs stays in the outbox for the next update', withToken(async () => {
  const gh = fakeGitHub();
  const store = createStore({ fetchImpl: gh.fetchImpl });
  await store.publishVerdict({ slug: 'acme-speaker-2', productName: 'Acme Speaker 2', score: 7.1 });
  const items = await store.listOutbox();
  await store.publishVerdict({ slug: 'acme-speaker-2', productName: 'Acme Speaker 2', score: 7.3 });
  // Simulate the race: put live the version listed before the second approval.
  const realList = store.listOutbox;
  store.listOutbox = async () => items;
  await store.putLive();
  store.listOutbox = realList;
  assert.equal(gh.json(SITE, 'client/src/data/verdicts/acme-speaker-2.json').score, 7.1);
  assert.equal((await store.listOutbox()).length, 1, 'the newer approval still waits');
  await store.putLive();
  assert.equal(gh.json(SITE, 'client/src/data/verdicts/acme-speaker-2.json').score, 7.3);
}));

test('put live: outbox names, commit message and /admin wording', () => {
  assert.deepEqual(parseOutboxName('verdict.sony-wh-1000xm6.json'), { kind: 'verdict', slug: 'sony-wh-1000xm6' });
  assert.deepEqual(parseOutboxName('photo.sony-wh-1000xm6.jpg'), { kind: 'photo', slug: 'sony-wh-1000xm6' });
  assert.equal(parseOutboxName('photo.sony.json'), null);
  assert.equal(parseOutboxName('../verdict.x.json'), null);
  assert.equal(parseOutboxName('script.x.json'), null);
  assert.match(putLiveMessage([{ kind: 'verdict', slug: 'a' }, { kind: 'verdict', slug: 'b' }, { kind: 'photo', slug: 'a' }]), /^Put live: 2 verdicts, 1 photo\n\n- verdict: a\n- verdict: b\n- photo: a\n$/);
  assert.equal(putLiveSummary([{ kind: 'verdict', slug: 'a' }, { kind: 'photo', slug: 'a' }, { kind: 'comparison', slug: 'x' }]), '1 verdict, 1 photo and 1 comparison');
  const keys = waitingKeys([{ kind: 'verdict', slug: 'a' }]);
  assert.ok(keys.has('verdict:a'));
  assert.equal(statusBadge({ status: 'approved' }, { waiting: true }).text, 'Approved, goes live at the next update');
  assert.equal(statusBadge({ status: 'approved' }).text, 'Live');
});

test('put live: vercel.json deploys main only, and a daily put-live runs before IndexNow', async () => {
  const { readFile } = await import('node:fs/promises');
  const config = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.equal(config.git.deploymentEnabled.main, true);
  assert.equal(config.git.deploymentEnabled['**'], false);
  const hour = (p) => Number(config.crons.find((c) => c.path === p).schedule.split(' ')[1]);
  assert.ok(hour('/api/cron/put-live') < hour('/api/cron/indexnow'));
});
