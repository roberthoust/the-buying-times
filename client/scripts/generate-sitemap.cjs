const fs = require('fs');
const path = require('path');

const baseUrl = 'https://thebuyingtimes.vercel.app';

const staticRoutes = [
  '/',
  '/reviews',
  '/blog',
  '/guides',
  '/about',
  '/contact',
  '/privacy'
];

// These could eventually come from a JSON file
const blogSlugs = [
  'how-to-choose-a-blender',
  'how-to-choose-best-ssd',
  'what-makes-a-good-air-fryer'
];

const guideSlugs = [
  'ultimate-home-office-2025'
];

// Load dynamic reviews
const reviewsPath = path.join(__dirname, '../src/data/reviews.json');
let reviewRoutes = [];
try {
  const reviews = JSON.parse(fs.readFileSync(reviewsPath, 'utf-8'));
  reviewRoutes = reviews.map((r) => `/reviews/${r.id}`);
} catch (err) {
  console.error('❌ Failed to read reviews.json:', err.message);
}

const blogRoutes = blogSlugs.map((slug) => `/blog/${slug}`);
const guideRoutes = guideSlugs.map((slug) => `/guides/${slug}`);

const allRoutes = [...staticRoutes, ...reviewRoutes, ...blogRoutes, ...guideRoutes];

const xml = `<?xml version='1.0' encoding='utf-8'?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${allRoutes
  .map((route) => `  <url><loc>${baseUrl}${route}</loc></url>`)
  .join('\n')}
</urlset>`;

const outPath = path.join(__dirname, '../public/sitemap.xml');
fs.writeFileSync(outPath, xml, 'utf-8');
console.log('✅  sitemap.xml generated at public/sitemap.xml');