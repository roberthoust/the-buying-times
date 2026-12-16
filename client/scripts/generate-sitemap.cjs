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

// Comparison articles, only while both of their verdicts are live.
const comparisonDir = path.join(__dirname, '../src/data/comparisons');
const live = new Set(verdictRoutes.map((r) => r.loc.slice('/reviews/'.length)));
const comparisonRoutes = (fs.existsSync(comparisonDir) ? fs.readdirSync(comparisonDir) : [])
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.join(comparisonDir, f), 'utf-8')))
  .filter((c) => live.has(c.a) && live.has(c.b))
  .map((c) => ({ loc: `/compare/${c.slug}`, lastmod: c.updated }));

// "Best X" guides: every subcategory with at least 2 verdicts (src/lib/best.js).
const perSub = {};
for (const file of fs.readdirSync(verdictDir).filter((f) => f.endsWith('.json'))) {
  const v = JSON.parse(fs.readFileSync(path.join(verdictDir, file), 'utf-8'));
  if (!v.subcategory) continue;
  (perSub[v.subcategory] ||= []).push(v.updated || v.published);
}
const bestRoutes = Object.entries(perSub)
  .filter(([, dates]) => dates.length >= 2)
  .map(([sub, dates]) => ({ loc: `/best/${sub}`, lastmod: dates.sort().pop() }));

const routes = [
  ...staticRoutes.map((loc) => ({ loc })),
  ...[...new Set(categoryRoutes)].map((loc) => ({ loc })),
  ...verdictRoutes,
  ...comparisonRoutes,
  ...bestRoutes,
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
