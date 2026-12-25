// API functions that read src/data must find it whatever the working directory
// is: on Vercel it is /var/task, while the files are under /var/task/client.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import bestUses from '../api/admin/best-uses.js';
import checkLinks from '../api/cron/check-links.js';
import indexnow from '../api/cron/indexnow.js';
import { COOKIE, makeSession } from '../pipeline/auth.js';

const CLIENT = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, CLIENT), 'utf8');
const useFit = JSON.parse(read('tests/fixtures/useFit-headphones.json'));
const rankedVerdicts = JSON.parse(read('tests/fixtures/verdicts.json')); // the ones that ranking was written from
const saved = { cwd: process.cwd(), env: { ...process.env }, fetch: globalThis.fetch };
const writes = [];

// GitHub: one waiting ranking, and the published verdicts it was written from.
// Any other address (source links, IndexNow) just answers 200.
async function fakeFetch(url, { method = 'GET', body } = {}) {
  if (!String(url).startsWith('https://api.github.com/')) return new Response('', { status: 200 });
  const file = String(url).match(/\/contents\/([^?]+)/)[1];
  if (method === 'PUT') {
    writes.push({ file, data: JSON.parse(Buffer.from(JSON.parse(body).content, 'base64').toString('utf8')) });
    return Response.json({});
  }
  let text = null;
  if (file === 'usefit/headphones-1.json') text = JSON.stringify({ id: 'headphones-1', status: 'pending', useFit });
  else if (file.startsWith('client/src/data/verdicts/')) {
    const v = rankedVerdicts.find((x) => file.endsWith(`/${x.slug}.json`));
    if (v) text = JSON.stringify(v);
  }
  return text ? Response.json({ sha: 's', content: Buffer.from(text).toString('base64') }) : new Response('', { status: 404 });
}

async function call(handler, req) {
  const res = { setHeader() {}, status(s) { this.code = s; return this; }, json(b) { this.body = b; return this; } };
  await handler(req, res);
  return res;
}
const cron = { method: 'GET', headers: { authorization: 'Bearer cron-secret' } };

before(() => {
  Object.assign(process.env, { GITHUB_TOKEN: 'test', CRON_SECRET: 'cron-secret', ADMIN_SESSION_SECRET: 'x'.repeat(32) });
  globalThis.fetch = fakeFetch;
  process.chdir(tmpdir());
});
after(() => {
  process.chdir(saved.cwd);
  process.env = saved.env;
  globalThis.fetch = saved.fetch;
});

test('approving a best-for ranking works from another working directory', async () => {
  const req = { method: 'POST', headers: { cookie: `${COOKIE}=${makeSession()}` }, body: { id: 'headphones-1', action: 'approve' } };
  const res = await call(bestUses, req);
  assert.equal(res.code, 200, JSON.stringify(res.body));
  assert.equal(res.body.status, 'approved');
  assert.deepEqual(writes.map((w) => w.file), ['outbox/usefit.headphones.json', 'usefit/headphones-1.json']);
});

test('the link-check and IndexNow crons read src/data from another working directory', async () => {
  const count = readdirSync(new URL('src/data/verdicts/', CLIENT)).filter((f) => f.endsWith('.json')).length;
  const links = await call(checkLinks, cron);
  assert.equal(links.code, 200);
  assert.equal(links.body.verdicts, count);
  assert.equal((await call(indexnow, cron)).code, 200);
});
