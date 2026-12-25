import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createStore, parseOutboxName, putLiveMessage } from '../pipeline/store.js';
import { approveDraft } from '../pipeline/review.js';
import { putOnHold, releaseHold } from '../pipeline/hold.js';
import { approveProblems } from '../pipeline/problems.js';
import { brokenCitations, planUpdate } from '../pipeline/dependents.js';
import { brokenPage, HELD_TEXT, putLiveSummary, statusBadge, waitingKeys } from '../src/pages/admin/status.js';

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

// A rebuilt verdict numbers its sources again: o1 is another video, o2 is gone.
const src = (id, url) => ({ id, type: 'owner', outlet: 'YouTube', url });
const oldV = { slug: 'acme-a', subcategory: 'speakers', productName: 'Acme A', sources: [src('e1', 'https://x.test/review'), src('o1', 'https://x.test/1'), src('o2', 'https://x.test/2')] };
const newV = { ...oldV, sources: [src('e1', 'https://x.test/review'), src('o1', 'https://x.test/9')] };
const otherV = { slug: 'acme-b', subcategory: 'speakers', productName: 'Acme B', sources: [src('e1', 'https://x.test/b')] };
const comparison = (ref) => ({ slug: 'acme-a-vs-acme-b', a: 'acme-a', b: 'acme-b', chooseA: [{ text: 'x', sources: [ref] }], chooseB: [{ text: 'x', sources: ['b:e1'] }], rounds: [] });
const problemsPage = (id) => ({ slug: 'acme-a', problems: [{ heading: 'x', sources: [id] }] });
const ranking = (id) => ({ type: 'speakers', uses: { travel: [{ slug: 'acme-a', reasons: [{ text: 'x', sources: [id] }], weakSpot: { text: 'x', sources: ['e1'] } }] } });

test('a rebuilt verdict: finds citations that are gone and ones that now mean another source', () => {
  const page = (id) => ({ kind: 'problems', slug: 'acme-a', data: problemsPage(id) });
  assert.deepEqual(brokenCitations(page('o2'), oldV, newV), ['o2'], 'gone');
  assert.deepEqual(brokenCitations(page('o1'), oldV, newV), ['o1'], 'same id, different video');
  assert.deepEqual(brokenCitations(page('e1'), oldV, newV), []);
  assert.deepEqual(brokenCitations({ kind: 'usefit', slug: 'speakers', data: ranking('e1') }, oldV, { ...newV, subcategory: 'radios' }), ['e1'], 'moved to another type');
  // A corrected link to the same review isn't a new source.
  const dated = (url) => ({ ...oldV, sources: [{ ...src('e1', url), author: 'Ann', published: '2025-01-02' }] });
  assert.deepEqual(brokenCitations(page('e1'), dated('https://x.test/old'), dated('https://x.test/new')), []);
});

test('put live: a verdict that would break live pages waits, the rest goes live, and all go together once rewritten', withToken(async () => {
  const gh = fakeGitHub();
  const store = createStore({ fetchImpl: gh.fetchImpl });
  const at = (kind, slug) => `client/src/data/${kind}/${slug}.json`;
  // The site: both verdicts and three pages that cite acme-a.
  for (const v of [oldV, otherV]) await store.publishVerdict(v);
  await store.publishComparison(comparison('a:o2'));
  await store.publishProblems(problemsPage('o1'));
  await store.publishUseFit(ranking('o2'));
  assert.deepEqual((await store.putLive()).held, []);

  const breaks = await store.pagesBrokenBy(newV);
  assert.deepEqual(breaks.live.map((p) => `${p.kind}:${p.slug}`), ['comparison:acme-a-vs-acme-b', 'problems:acme-a', 'usefit:speakers']);

  // The rebuilt verdict and its photo wait; an unrelated verdict goes live.
  await store.publishImage('acme-a', Buffer.from([1, 2, 3]));
  await store.publishVerdict(newV);
  await store.publishVerdict({ ...otherV, slug: 'acme-c', productName: 'Acme C' });
  let result = await store.putLive();
  assert.deepEqual(result.items, [{ kind: 'verdict', slug: 'acme-c' }]);
  assert.deepEqual(result.held.map((h) => `${h.kind}:${h.slug}`).sort(), ['photo:acme-a', 'verdict:acme-a']);
  assert.equal(gh.json(SITE, at('verdicts', 'acme-a')).sources.length, 3, 'the live version stays');
  assert.equal(gh.file(SITE, 'client/public/images/reviews/acme-a/cover.jpg'), null);
  // The next pages are written from the approved version, not the live one.
  assert.equal((await store.getPublished('acme-a')).sources.length, 2);

  // One page rewritten isn't enough: that page waits with the verdict.
  await store.publishComparison(comparison('a:o1'));
  result = await store.putLive();
  assert.equal(result.committed, false);
  assert.deepEqual(result.held.find((h) => h.kind === 'verdict').breaks.map((b) => b.kind), ['problems', 'usefit']);
  assert.deepEqual(gh.json(SITE, at('comparisons', 'acme-a-vs-acme-b')).chooseA[0].sources, ['a:o2']);

  // All rewritten: everything goes live in one commit.
  await store.publishProblems(problemsPage('o1'));
  await store.publishUseFit(ranking('o1'));
  const before = gh.repo(SITE).commits.length;
  result = await store.putLive();
  assert.deepEqual(result.held, []);
  assert.equal(result.items.length, 5);
  assert.equal(gh.repo(SITE).commits.length, before + 1);
  assert.equal(gh.json(SITE, at('verdicts', 'acme-a')).sources.length, 2);
  assert.deepEqual(await store.listOutbox(), []);
}));

test('put live: holding one verdict back also holds the pages that need it', () => {
  // The comparison was rewritten for new versions of both products, but acme-a
  // must wait for its problems page, so acme-b waits too.
  const newB = { ...otherV, sources: [src('e1', 'https://x.test/b2')] };
  const { go, held } = planUpdate({
    waiting: [{ kind: 'verdict', slug: 'acme-a', data: newV }, { kind: 'verdict', slug: 'acme-b', data: newB }, { kind: 'comparison', slug: 'acme-a-vs-acme-b', data: comparison('a:o1') }],
    liveVerdicts: new Map([['acme-a', oldV], ['acme-b', otherV]]),
    livePages: [{ kind: 'comparison', slug: 'acme-a-vs-acme-b', data: comparison('a:o2') }, { kind: 'problems', slug: 'acme-a', data: problemsPage('o2') }],
  });
  assert.deepEqual(go, []);
  assert.deepEqual(held.map((h) => `${h.kind}:${h.slug}`).sort(), ['comparison:acme-a-vs-acme-b', 'verdict:acme-a', 'verdict:acme-b']);
});

test('approving: refused while approved pages written from the current version still wait to go live', async () => {
  const { readFile } = await import('node:fs/promises');
  const verdict = JSON.parse(await readFile(new URL('../src/data/verdicts/bose-quietcomfort-ultra-headphones.json', import.meta.url), 'utf8'));
  let published = 0;
  const store = {
    getDraft: async () => ({ id: 'x', status: 'pending', verdict, hasLocalImage: true }), getPublished: async () => verdict,
    pagesBrokenBy: async () => ({ live: [], waiting: [{ kind: 'problems', slug: verdict.slug, sources: ['o1'] }] }),
    publishVerdict: async () => { published++; return { where: 'x' }; }, saveDraft: async (d) => d,
  };
  await assert.rejects(approveDraft(store, 'x', { confirmFactCheck: true }), (err) => err.status === 409 && /still waiting to go live/.test(err.message));
  assert.equal(published, 0);
});

test('/admin: a held verdict says so, and each page to rewrite comes with its command', () => {
  assert.equal(statusBadge({ status: 'approved' }, { waiting: true, held: true }).text, HELD_TEXT);
  assert.deepEqual(brokenPage({ kind: 'comparison', slug: 'a-vs-b' }), { label: 'comparison a-vs-b', command: 'npm run compare -- a b' });
  assert.equal(brokenPage({ kind: 'usefit', slug: 'headphones' }).command, 'npm run best-uses -- headphones');
});

test('on hold: a held verdict or problems page can’t be approved until it is released', async () => {
  const { readFile } = await import('node:fs/promises');
  const verdict = JSON.parse(await readFile(new URL('../src/data/verdicts/bose-quietcomfort-ultra-headphones.json', import.meta.url), 'utf8'));
  const page = JSON.parse(await readFile(new URL('../src/data/problems/bose-quietcomfort-ultra-headphones.json', import.meta.url), 'utf8'));
  let draft = { id: 'v', status: 'pending', verdict, hasLocalImage: true };
  let problems = { id: 'p', status: 'pending', problems: page };
  const published = [];
  const store = {
    getDraft: async () => draft, saveDraft: async (d) => { draft = d; }, getProblems: async () => problems, saveProblems: async (d) => { problems = d; },
    getPublished: async () => verdict, getPublishedProblems: async () => page, listOutbox: async () => [],
    publishVerdict: async () => { published.push('verdict'); return { where: 'x' }; }, publishProblems: async () => { published.push('problems'); },
  };
  await assert.rejects(putOnHold(store, 'verdict', 'v', { reason: '  ' }), (err) => err.status === 400);
  await putOnHold(store, 'verdict', 'v', { reason: 'Owner videos show another model' });
  await putOnHold(store, 'problems', 'p', { reason: 'Written from the old verdict.' });
  assert.equal(draft.hold.reason, 'Owner videos show another model.');
  assert.equal(statusBadge(draft).text, 'On hold');
  await assert.rejects(approveDraft(store, 'v', { confirmFactCheck: true }), (err) => err.status === 409 && /On hold: Owner videos show another model\. Release the hold first/.test(err.message));
  await assert.rejects(approveProblems(store, 'p'), (err) => err.status === 409 && /On hold: Written from the old verdict/.test(err.message));
  assert.deepEqual(published, []);

  await releaseHold(store, 'verdict', 'v');
  await releaseHold(store, 'problems', 'p');
  assert.equal('hold' in draft, false);
  await assert.rejects(releaseHold(store, 'verdict', 'v'), (err) => err.status === 409);
  await approveDraft(store, 'v', { confirmFactCheck: true });
  await approveProblems(store, 'p');
  assert.deepEqual(published, ['verdict', 'problems']);
  // Live now (nothing waiting in the outbox): too late to hold it.
  await assert.rejects(putOnHold(store, 'verdict', 'v', { reason: 'x' }), (err) => err.status === 409 && /already live/.test(err.message));
});

test('on hold: put-live skips an approved item that was put on hold, and only that draft', withToken(async () => {
  const gh = fakeGitHub();
  const store = createStore({ fetchImpl: gh.fetchImpl });
  const page = { slug: 'acme-b', problems: [] };
  await store.publishVerdict(newV);
  await store.publishImage('acme-a', Buffer.from([1, 2, 3]));
  await store.publishVerdict({ ...otherV, slug: 'acme-a-2', productName: 'Acme A 2' });
  await store.publishProblems(page);
  await store.saveDraft({ id: 'acme-a-202612250900', status: 'approved', approvedAt: '2026-12-25T10:00:00Z', createdAt: '2026-12-25T09:00:00Z', verdict: newV });
  // An older held draft of another product, replaced by a newer approved one: doesn't count.
  await store.saveDraft({ id: 'acme-a-2-202612240900', status: 'pending', createdAt: '2026-12-24T09:00:00Z', verdict: { ...otherV, slug: 'acme-a-2' }, hold: { reason: 'Old.', at: '2026-12-24T09:00:00Z' } });
  await store.saveDraft({ id: 'acme-a-2-202612250900', status: 'approved', approvedAt: '2026-12-25T10:00:00Z', createdAt: '2026-12-25T09:00:00Z', verdict: { ...otherV, slug: 'acme-a-2' } });
  await store.saveProblems({ id: 'acme-b-202612250900', status: 'approved', approvedAt: '2026-12-25T10:00:00Z', createdAt: '2026-12-25T09:00:00Z', problems: page });
  await putOnHold(store, 'verdict', 'acme-a-202612250900', { reason: 'Wrong model.' });
  await putOnHold(store, 'problems', 'acme-b-202612250900', { reason: 'Wrong page.' });

  let result = await store.putLive();
  assert.deepEqual(result.items, [{ kind: 'verdict', slug: 'acme-a-2' }]);
  assert.deepEqual(result.held.map((h) => `${h.kind}:${h.slug} ${h.hold || h.because}`).sort(), ['photo:acme-a acme-a', 'problems:acme-b Wrong page.', 'verdict:acme-a Wrong model.']);
  assert.equal(gh.file(SITE, 'client/src/data/verdicts/acme-a.json'), null);

  await releaseHold(store, 'verdict', 'acme-a-202612250900');
  await releaseHold(store, 'problems', 'acme-b-202612250900');
  result = await store.putLive();
  assert.deepEqual(result.held, []);
  assert.equal(result.items.length, 3);
}));
