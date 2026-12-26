// Every page as the build writes it: which addresses exist, what their head
// tags say, and that no link or redirect leads to a missing page.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { appShell, jsonLdTypes, pageHtml, redirectHtml } from '../scripts/staticHtml.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const { routes } = createRequire(import.meta.url)('../scripts/generate-sitemap.cjs');
const listed = routes.map((r) => r.loc);
const vercel = JSON.parse(read('../vercel.json'));
const template = read('../index.html');
// The use pages that were live before air fryers got sections instead.
const DROPPED = ['small-kitchens', 'easy-cleanup', 'quiet', 'crispy-food'].map((u) => `/best/air-fryers-for-${u}`);

let vite;
let unlisted;
let redirects;
const html = new Map();

before(async () => {
  vite = await createServer({ root: fileURLToPath(new URL('..', import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
  const app = await vite.ssrLoadModule('/src/entry-server.jsx');
  unlisted = app.unlistedPages();
  redirects = app.unlistedRedirects();
  for (const route of [...listed, ...unlisted, '/404']) html.set(route, pageHtml(template, route, app.render(route)));
});
after(() => vite.close());

const canonical = (page) => page.match(/rel="canonical" href="https:\/\/buyingverdict\.com([^"]*)"/)?.[1];
const noindex = (page) => /name="robots" content="noindex"/.test(page);

test('sitemap pages: each is its own canonical address, indexable, with one title', () => {
  assert.equal(new Set(listed).size, listed.length);
  for (const route of listed) {
    const page = html.get(route);
    assert.equal(canonical(page), route);
    assert.ok(!noindex(page), route);
    assert.equal(page.match(/<title/g).length, 1, route);
  }
});

test('structured data: Articles, never a Product, Review or Rating', () => {
  for (const [route, page] of html) {
    const types = jsonLdTypes(page);
    assert.ok(!types.some((t) => /Product|Review|Rating/.test(t)), `${route}: ${types}`);
    if (/^\/(reviews|compare|problems)\/./.test(route) && !noindex(page)) assert.ok(types.includes('Article') && types.includes('Thing'), route);
  }
  // The build stops on one, however deep it is.
  const helmet = { title: '', meta: '', link: '', script: '<script type="application/ld+json">{"@type":"Article","about":[{"@type":"Product"}]}</script>' };
  assert.throws(() => pageHtml(template, '/x', { html: '<main><p>x</p></main>', helmet }), /\/x has structured data search engines refuse: Product/);
  assert.throws(() => pageHtml(template, '/x', { html: '<main></main>', helmet }), /no content/);
});

test('404 page and app shell: noindex, and neither claims to be the home page', () => {
  const missing = html.get('/404');
  assert.match(missing, /We could not find that page/);
  for (const page of [missing, appShell(template)]) {
    assert.ok(noindex(page));
    assert.equal(canonical(page), undefined);
    assert.ok(!page.includes('Every review, one verdict</title>'));
    assert.ok(!page.includes('name="description"'));
  }
});

test('vercel.json: only /admin and /search open the app shell, so other unknown addresses are a 404', () => {
  assert.deepEqual(vercel.rewrites, [{ source: '/admin', destination: '/app.html' }, { source: '/search', destination: '/app.html' }]);
});

test('unlisted pages: work, but stay out of search and of the sitemap', () => {
  assert.ok(unlisted.includes('/reviews/brother-hl-l2405w'));
  for (const route of unlisted) {
    assert.ok(noindex(html.get(route)), route);
    assert.ok(!listed.includes(route), route);
  }
});

test('redirects: every source is not a page, every target is one', () => {
  assert.ok(redirects.some(([from]) => from === '/compare/jbl-charge-5-vs-jbl-flip-6'));
  const pages = new Set([...listed, ...unlisted]);
  for (const [from, to] of [...redirects, ...vercel.redirects.map((r) => [r.source, r.destination])]) {
    assert.ok(!pages.has(from), `${from} is a page and redirects`);
    assert.ok(pages.has(to), `${from} redirects to ${to}, which is not a page`);
  }
  assert.match(redirectHtml('/reviews/x'), /http-equiv="refresh" content="0; url=\/reviews\/x"/);
});

test('folded use pages: gone from the sitemap, each with a temporary redirect to its Best page', () => {
  for (const from of DROPPED) {
    assert.ok(!listed.includes(from));
    assert.deepEqual(vercel.redirects.filter((r) => r.source === from), [{ source: from, destination: '/best/air-fryers', permanent: false }]);
    assert.ok(html.has('/best/air-fryers')); // the section itself comes and goes with the ranking
  }
  assert.ok(!listed.some((r) => /^\/best\/(air-fryers|speakers)-for-/.test(r)));
});

test('links: every internal link leads to a page, and every #part exists on it', () => {
  const app = new Set(['/search', '/admin']);
  for (const [route, page] of html) {
    const ids = (p) => new Set([...p.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
    for (const [, href] of page.matchAll(/<a [^>]*?href="([/#][^"]*)"/g)) {
      const [address, part] = href.split('#');
      const target = address.split('?')[0] || route;
      assert.ok(html.has(target) || app.has(target), `${route} links to ${href}`);
      if (part) assert.ok(ids(html.get(target)).has(part), `${route} links to ${href}, which has no such part`);
    }
  }
});

test('price buttons: every verdict and comparison opens with one, below the affiliate disclosure', () => {
  const pages = [...html].filter(([route]) => listed.includes(route) && /^\/(reviews|compare)\/./.test(route));
  assert.ok(pages.some(([route]) => route.startsWith('/compare/')));
  for (const [route, page] of pages) {
    const disclosure = page.indexOf('As an Amazon Associate');
    const button = page.indexOf('href="https://www.amazon.com/');
    assert.ok(disclosure > 0 && disclosure < button, `${route}: the disclosure comes before the first store link`);
    if (!route.startsWith('/compare/')) continue;
    const pick = page.indexOf('id="best-pick"');
    assert.ok(disclosure < pick && pick < button, `${route}: the first store link is in the best pick box`);
  }
});

test('wording: no page claims a person reads or fact-checks every draft', () => {
  for (const [route, page] of html) {
    const text = page.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, '');
    assert.doesNotMatch(text, /editor (?:reads|reading|has checked|checked)|checked by an editor|(?:reads|read) every draft/i, route);
  }
  assert.match(html.get('/how-we-make-verdicts'), /Nothing publishes automatically\. An editor approves or rejects every verdict\./);
});
