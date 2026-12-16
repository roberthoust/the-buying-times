// Prerenders every page in the sitemap to static HTML (dist/<path>/index.html)
// after the normal build, so search engines and link previews (Google,
// iMessage, Slack, Pinterest...) get the full page, title, description,
// Open Graph tags and structured data without running JavaScript.
// Vercel serves these files first; anything else falls back to the app.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const { render } = await import(pathToFileURL(path.join(root, 'dist-ssr', 'entry-server.js')).href);

const template = await readFile(path.join(dist, 'index.html'), 'utf8');
const sitemap = await readFile(path.join(dist, 'sitemap.xml'), 'utf8');
const routes = [...sitemap.matchAll(/<loc>https?:\/\/[^/]+(\/[^<]*)<\/loc>/g)].map((m) => m[1]);

// The template's own title, description and social tags are replaced by each page's.
const baseHead = template
  .replace(/<title>[\s\S]*?<\/title>/, '')
  .replace(/<meta\s+name="description"[\s\S]*?\/>/, '');

let count = 0;
for (const route of routes) {
  const { html, helmet } = render(route);
  const head = [helmet.title, helmet.meta, helmet.link, helmet.script].map((part) => part.toString()).join('\n    ');
  const page = baseHead
    .replace('</head>', `    ${head}\n  </head>`)
    .replace('<div id="root"></div>', `<div id="root">${html}</div>`);
  if (!page.includes('<div id="root"><')) throw new Error(`Prerender of ${route} produced no content`);
  const file = route === '/' ? path.join(dist, 'index.html') : path.join(dist, route, 'index.html');
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, page);
  count++;
}
console.log(`prerendered ${count} pages`);
