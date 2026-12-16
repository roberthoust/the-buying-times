// Builds public/sitemap.xml from the published verdicts and static pages.
const fs = require('fs');
const path = require('path');

const baseUrl = 'https://buyingverdict.com';
const verdictDir = path.join(__dirname, '../src/data/verdicts');

const staticRoutes = ['/', '/reviews', '/compare', '/how-we-make-verdicts', '/about', '/contact', '/privacy',
  '/guides', '/guides/ultimate-home-office-2025', '/blog', '/blog/what-makes-a-good-air-fryer',
  '/blog/how-to-choose-a-blender', '/blog/how-to-choose-best-ssd'];
const categoryRoutes = [];
const verdictRoutes = [];

for (const file of fs.readdirSync(verdictDir).filter((f) => f.endsWith('.json'))) {
  const v = JSON.parse(fs.readFileSync(path.join(verdictDir, file), 'utf-8'));
  verdictRoutes.push({ loc: `/reviews/${v.slug}`, lastmod: v.updated });
  categoryRoutes.push(`/category/${v.category}`, `/category/${v.category}/${v.subcategory}`);
}

const routes = [
  ...staticRoutes.map((loc) => ({ loc })),
  ...[...new Set(categoryRoutes)].map((loc) => ({ loc })),
  ...verdictRoutes,
];

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${routes
  .map((r) => `  <url><loc>${baseUrl}${r.loc}</loc>${r.lastmod ? `<lastmod>${r.lastmod}</lastmod>` : ''}</url>`)
  .join('\n')}
</urlset>
`;

for (const out of ['../public/sitemap.xml', '../dist/sitemap.xml']) {
  const target = path.join(__dirname, out);
  if (fs.existsSync(path.dirname(target))) fs.writeFileSync(target, xml, 'utf-8');
}
console.log(`sitemap.xml: ${routes.length} URLs`);
