// Builds public/sitemap.xml from the published verdicts and static pages.
// Also exports the list of routes, for the tests.
const fs = require('fs');
const path = require('path');

const baseUrl = 'https://buyingverdict.com';
const verdictDir = path.join(__dirname, '../src/data/verdicts');

const staticRoutes = ['/', '/reviews', '/compare', '/how-we-make-verdicts', '/about', '/contact', '/privacy', '/terms', '/disclosure',
  '/guides', '/finder'];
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

// "Common problems" articles, only while their verdict is live.
const problemsDir = path.join(__dirname, '../src/data/problems');
const problemsRoutes = (fs.existsSync(problemsDir) ? fs.readdirSync(problemsDir) : [])
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.join(problemsDir, f), 'utf-8')))
  .filter((p) => live.has(p.slug))
  .map((p) => ({ loc: `/problems/${p.slug}`, lastmod: p.updated }));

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
const later = (a, b) => (a > b ? a : b);

// "Best X for a use" pages: a use in src/data/finder.json with at least 3
// published verdicts rated a decent fit or better in the approved AI ranking
// (src/data/useFit/<type>.json). Same rule as src/lib/bestUse.js: only product
// types with "usePages": true have separate pages; the others show their uses
// on /best/<type>, so that page is as new as its ranking.
const MIN_USE_PICKS = 3;
const MIN_PICK_FIT = 3;
const useFitDir = path.join(__dirname, '../src/data/useFit');
const useFits = Object.fromEntries((fs.existsSync(useFitDir) ? fs.readdirSync(useFitDir) : []).filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.join(useFitDir, f), 'utf-8'))).map((u) => [u.type, u]));
const finder = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/data/finder.json'), 'utf-8'));
const published = Object.fromEntries(fs.readdirSync(verdictDir).filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.join(verdictDir, f), 'utf-8'))).map((v) => [v.slug, v]));
const useRoutes = [];
for (const [type, t] of Object.entries(finder)) {
  if (type.startsWith('_')) continue;
  for (const use of t.uses) {
    const ranked = useFits[type];
    const picks = (ranked?.uses[use.id] || [])
      .filter((r) => r.fit >= MIN_PICK_FIT && published[r.slug]?.subcategory === type)
      .map((r) => published[r.slug]);
    if (picks.length < MIN_USE_PICKS) continue;
    if (t.usePages !== true) {
      const best = bestRoutes.find((r) => r.loc === `/best/${type}`);
      best.lastmod = later(best.lastmod, ranked.updated || ranked.generated);
    } else {
      useRoutes.push({ loc: `/best/${type}-for-${use.page || use.id}`, lastmod: [ranked.updated || ranked.generated, ...picks.map((v) => v.updated || v.published)].sort().pop() });
    }
  }
}

const routes = [
  ...staticRoutes.map((loc) => ({ loc })),
  ...[...new Set(categoryRoutes)].map((loc) => ({ loc })),
  ...verdictRoutes,
  ...comparisonRoutes,
  ...problemsRoutes,
  ...bestRoutes,
  ...useRoutes,
];

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${routes
  .map((r) => `  <url><loc>${baseUrl}${r.loc}</loc>${r.lastmod ? `<lastmod>${r.lastmod}</lastmod>` : ''}</url>`)
  .join('\n')}
</urlset>
`;

module.exports = { routes };

if (require.main === module) {
  for (const out of ['../public/sitemap.xml', '../dist/sitemap.xml']) {
    const target = path.join(__dirname, out);
    if (fs.existsSync(path.dirname(target))) fs.writeFileSync(target, xml, 'utf-8');
  }
  console.log(`sitemap.xml: ${routes.length} URLs`);
}
