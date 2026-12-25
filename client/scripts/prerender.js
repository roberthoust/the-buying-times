// Writes the site's static HTML after the normal build, so search engines and
// link previews (Google, iMessage, Slack, Pinterest...) get the full page,
// title, description, Open Graph tags and structured data without running
// JavaScript:
//   - every page in the sitemap, and the working pages that aren't in it
//     (src/lib/unlistedPages.js): dist/<path>/index.html
//   - 404.html, which Vercel sends with status 404 for any other address
//   - app.html, the empty app for /admin and /search (rewrites in vercel.json)
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { appShell, pageHtml, redirectHtml } from './staticHtml.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const { render, unlistedPages, unlistedRedirects } = await import(pathToFileURL(path.join(root, 'dist-ssr', 'entry-server.js')).href);

const template = await readFile(path.join(dist, 'index.html'), 'utf8');
const sitemap = await readFile(path.join(dist, 'sitemap.xml'), 'utf8');
const listed = [...sitemap.matchAll(/<loc>https?:\/\/[^/]+(\/[^<]*)<\/loc>/g)].map((m) => m[1]);

async function write(name, html) {
  const file = path.join(dist, name);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, html);
}
const fileFor = (route) => path.join(route, 'index.html');

const pages = unlistedPages();
for (const route of [...listed, ...pages]) await write(fileFor(route), pageHtml(template, route, render(route)));

const redirects = unlistedRedirects();
for (const [from, to] of redirects) await write(fileFor(from), redirectHtml(to));

await write('404.html', pageHtml(template, '/404', render('/404')));
await write('app.html', appShell(template));
console.log(`prerendered ${listed.length} pages, ${pages.length} unlisted pages, ${redirects.length} redirects, 404.html and app.html`);
