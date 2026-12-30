// The HTML files scripts/prerender.js writes. Pure functions, so they can be tested without a build.
import { SITE_NAME, absoluteUrl } from '../src/lib/site.js';

// Google doesn't allow marking up a score made from other sites' reviews as a
// rating of our own, and refuses a Product without an offer or rating.
const REFUSED_TYPES = /^(Product|Review|Rating|AggregateRating)$/;

// Every "@type" in a page's structured data, at any depth.
export function jsonLdTypes(html) {
  const types = [];
  const walk = (x) => {
    if (!x || typeof x !== 'object') return;
    if (x['@type']) types.push(...[].concat(x['@type']));
    Object.values(x).forEach(walk);
  };
  for (const m of html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) walk(JSON.parse(m[1]));
  return types;
}

// The built template without its own title and description.
const bare = (template) => template
  .replace(/<title>[\s\S]*?<\/title>/, '')
  .replace(/<meta\s+name="description"[\s\S]*?\/>/, '');

// One page: its own head tags and content. Fails the build on an empty page or refused structured data.
export function pageHtml(template, route, { html, helmet }) {
  if (!/<main>\s*</.test(html) || html.includes('<main></main>')) throw new Error(`Prerender of ${route} produced no content`);
  const head = [helmet.title, helmet.meta, helmet.link, helmet.script].map((part) => part.toString()).join('\n    ');
  const page = bare(template)
    .replace('</head>', () => `    ${head}\n  </head>`)
    .replace('<div id="root"></div>', () => `<div id="root" data-page="${route}">${html}</div>`);
  const refused = jsonLdTypes(page).filter((t) => REFUSED_TYPES.test(t));
  if (refused.length) throw new Error(`${route} has structured data search engines refuse: ${refused.join(', ')}`);
  return page;
}

// The app without a page in it, for addresses only the browser can render. It
// has no canonical address, and data-rh lets the app replace its head tags.
export const appShell = (template) => bare(template)
  .replace('</head>', `    <title data-rh="true">${SITE_NAME}</title>\n    <meta data-rh="true" name="robots" content="noindex" />\n  </head>`);

// An address that moved. Search engines treat an immediate refresh as a permanent redirect.
export const redirectHtml = (to) => `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>${SITE_NAME}</title>
    <meta http-equiv="refresh" content="0; url=${to}" />
    <link rel="canonical" href="${absoluteUrl(to)}" />
  </head>
  <body><p>This page has moved: <a href="${to}">${absoluteUrl(to)}</a></p></body>
</html>
`;
