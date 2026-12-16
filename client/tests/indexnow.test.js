// IndexNow: the daily cron sends recently approved verdicts to Bing and friends.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { INDEXNOW_KEY, recentUrls, submitUrls } from '../pipeline/indexnow.js';

test('indexnow: sends only verdicts approved or updated in the last two days, with the key the site serves', async () => {
  const now = new Date('2026-12-16T15:00:00Z');
  const verdicts = [
    { slug: 'new-one', published: '2026-12-16', updated: '2026-12-16' },
    { slug: 'edited', published: '2026-11-01', updated: '2026-12-15' },
    { slug: 'old', published: '2026-11-01', updated: '2026-11-02' },
  ];
  const urls = recentUrls(verdicts, { now });
  assert.deepEqual(urls, [
    'https://buyingverdict.com/reviews/new-one',
    'https://buyingverdict.com/reviews/edited',
    'https://buyingverdict.com/reviews',
    'https://buyingverdict.com/',
  ]);
  assert.deepEqual(recentUrls([verdicts[2]], { now }), []);

  // The key file is in public/, so https://buyingverdict.com/<key>.txt serves it.
  assert.equal(readFileSync(new URL(`../public/${INDEXNOW_KEY}.txt`, import.meta.url), 'utf8').trim(), INDEXNOW_KEY);

  const sent = [];
  const ok = async (url, init) => { sent.push({ url, body: JSON.parse(init.body) }); return { status: 202 }; };
  assert.deepEqual(await submitUrls(urls, { fetchImpl: ok }), { submitted: 4, status: 202 });
  assert.equal(sent[0].url, 'https://api.indexnow.org/indexnow');
  assert.deepEqual(sent[0].body, { host: 'buyingverdict.com', key: INDEXNOW_KEY, keyLocation: `https://buyingverdict.com/${INDEXNOW_KEY}.txt`, urlList: urls });

  // Nothing new: no request at all. A refusal is reported, not hidden.
  assert.deepEqual(await submitUrls([], { fetchImpl: () => assert.fail('no request') }), { submitted: 0, status: null });
  await assert.rejects(submitUrls(urls, { fetchImpl: async () => ({ status: 403 }) }), /IndexNow refused the URLs: 403/);
});
