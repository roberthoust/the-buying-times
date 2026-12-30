// Site-wide settings shared by pages, the sitemap script and (later) the pipeline.
export const SITE_NAME = 'Buying Verdict';
export const SITE_URL = 'https://buyingverdict.com';
export const TAGLINE = 'Every review, one verdict.';
export const SITE_DESCRIPTION =
  'Buying Verdict sums up what expert reviewers and real owners say about a product, with every source linked, so you can decide fast.';
export const AMAZON_TAG = 'rhoustee-20';

export const TRANSPARENCY_NOTE =
  'This verdict was written with AI from the expert and owner reviews listed below. Automated checks compare it with our notes from those sources, and an editor approves it before it goes live.';
export const AFFILIATE_DISCLOSURE =
  'As an Amazon Associate, Buying Verdict earns from qualifying purchases. Buying through our links costs you nothing extra and never changes a verdict.';

export const CATEGORIES = {
  tech: {
    name: 'Tech',
    subcategories: {
      headphones: 'Headphones',
      earbuds: 'Earbuds',
      speakers: 'Speakers',
      laptops: 'Laptops',
      tablets: 'Tablets',
      phones: 'Phones',
      smartwatches: 'Smartwatches',
      'e-readers': 'E-readers',
      monitors: 'Monitors',
      tvs: 'TVs',
      keyboards: 'Keyboards',
      mice: 'Mice',
      storage: 'Storage',
    },
  },
  home: {
    name: 'Home',
    subcategories: {
      'stick-vacuums': 'Stick vacuums',
      'upright-vacuums': 'Upright vacuums',
      'robot-vacuums': 'Robot vacuums',
      'air-purifiers': 'Air purifiers',
      humidifiers: 'Humidifiers',
      printers: 'Printers',
      backpacks: 'Backpacks',
    },
  },
  kitchen: {
    name: 'Kitchen',
    subcategories: {
      'air-fryers': 'Air fryers',
      'pressure-cookers': 'Pressure cookers',
      'espresso-machines': 'Espresso machines',
      'coffee-makers': 'Coffee makers',
      blenders: 'Blenders',
      'ice-cream-makers': 'Ice cream makers',
      'toaster-ovens': 'Toaster ovens',
    },
  },
};

// Every subcategory, and the category it belongs to. The research step must
// pick one of these, so a product always lands on a real category page (an
// air fryer can't end up as "air-fryer" or "kitchen-appliances").
export const SUBCATEGORIES = Object.entries(CATEGORIES).flatMap(([category, c]) => Object.keys(c.subcategories).map((sub) => ({ category, sub })));
export const categoryOf = (sub) => SUBCATEGORIES.find((s) => s.sub === sub)?.category || null;

// Official social profiles. Shown in the footer, and search engines use the
// URLs (schema.org sameAs) to connect the accounts to the site.
export const SOCIALS = [
  { name: 'Pinterest', url: 'https://www.pinterest.com/buyingverdict/' },
  { name: 'Instagram', url: 'https://www.instagram.com/buyingverdict/' },
  { name: 'TikTok', url: 'https://www.tiktok.com/@buyingverdict' },
  { name: 'YouTube', url: 'https://www.youtube.com/@buyingverdict' },
];
export const SOCIAL_PROFILES = SOCIALS.map((s) => s.url);

// Display name of a subcategory. A subcategory the pipeline invents that isn't
// listed above still gets a readable name, so its pages never 404.
export function subcategoryName(category, subcategory) {
  const listed = CATEGORIES[category]?.subcategories?.[subcategory];
  if (listed) return listed;
  if (!subcategory) return null;
  const words = subcategory.replace(/-/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export const absoluteUrl = (path = '/') => `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;

// Amazon link for a product. With an ASIN we build the link ourselves so the
// tag is always ours; otherwise we use the saved Associates link as-is.
export function amazonLink(amazon = {}) {
  if (amazon.asin) return `https://www.amazon.com/dp/${amazon.asin}?tag=${AMAZON_TAG}`;
  return amazon.url || null;
}

// schema.org data that tells search engines who publishes the site.
export const CONTACT_EMAIL = 'hello@buyingverdict.com';

export const ORGANIZATION_LD = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: SITE_NAME,
  url: SITE_URL,
  logo: absoluteUrl('/web-app-manifest-512x512.png'),
  email: CONTACT_EMAIL,
  ...(SOCIAL_PROFILES.length ? { sameAs: SOCIAL_PROFILES } : {}),
};

// Breadcrumb trail for search results, from a list of [name, path] pairs.
export const breadcrumbLd = (items) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: absoluteUrl(path) })),
});

// The <title> of a verdict page: "<Product> review: 7.5/10, Consider", from
// the score and label the code computes. Search results cut titles at about
// 65 characters, so the site name is added only when it fits, then the label
// is dropped, then a trailing "with ..." clause of a long product name.
export const MAX_TITLE_LENGTH = 65;
const fullName = (productName, brand) => (brand && !productName.toLowerCase().startsWith(brand.toLowerCase()) ? `${brand} ${productName}` : productName);
const fitTitle = (options) => {
  const withSite = `${options[0]} | ${SITE_NAME}`;
  if (withSite.length <= MAX_TITLE_LENGTH) return withSite;
  return options.find((t) => t.length <= MAX_TITLE_LENGTH) || options[options.length - 1];
};

export function verdictTitle({ productName, brand, score, label }) {
  const name = fullName(productName, brand);
  const shortName = name.replace(/\s+with\s+.*$/i, '');
  const rating = typeof score === 'number' ? `${score.toFixed(1)}/10` : null;
  const options = [];
  for (const n of shortName === name ? [name] : [name, shortName]) {
    if (!rating) options.push(`${n} review: the verdict`);
    else {
      if (label) options.push(`${n} review: ${rating}, ${label}`);
      options.push(`${n} review: ${rating}`);
    }
  }
  return fitTitle(options);
}

// The <title> of a "common problems" page: "Sony WH-1000XM6 problems:
// comfort, touch controls and more", fitted the same way as verdictTitle
// (site name only if it fits, then fewer topics, then a shorter name).
export function problemsTitle({ productName, brand, topics = [] }) {
  const name = fullName(productName, brand);
  const shortName = name.replace(/\s+with\s+.*$/i, '');
  const options = [];
  for (const n of shortName === name ? [name] : [name, shortName]) {
    if (topics.length > 1) options.push(`${n} problems: ${topics[0]}, ${topics[1]} and more`);
    if (topics.length > 0) options.push(`${n} problems: ${topics[0]} and more`);
    options.push(`${n} problems`);
  }
  return fitTitle(options);
}

// The <title> of a comparison page: "Sony WH-1000XM6 vs Bose QuietComfort Ultra
// Headphones: which should you buy?". When that is too long, a brand both
// products share is said once, then a trailing "with ..." clause is dropped,
// and only then the question. If the names alone are still too long, a size after
// a comma goes, and words both names end with are said once ("Bose QuietComfort
// Ultra vs QuietComfort Headphones (2023)").
export function comparisonTitle(a, b) {
  const short = (n) => n.replace(/\s+with\s+.*$/i, '');
  const [nameA, nameB] = [fullName(a.productName, a.brand), fullName(b.productName, b.brand)];
  const once = (n) => (a.brand && a.brand === b.brand && n.toLowerCase().startsWith(`${b.brand.toLowerCase()} `) ? n.slice(b.brand.length + 1) : n);
  const pairs = [[nameA, nameB], [nameA, once(nameB)], [short(nameA), short(nameB)], [short(nameA), once(short(nameB))]].map(([x, y]) => `${x} vs ${y}`);
  const words = (n) => n.toLowerCase().split(/[^a-z0-9]+/);
  const lastB = once(short(nameB)).replace(/,.*$/, '');
  const lastA = short(nameA).replace(/,.*$/, '').split(' ');
  while (lastA.length > 2 && words(lastB).includes(lastA.at(-1).toLowerCase())) lastA.pop();
  return fitTitle([...pairs.map((p) => `${p}: which should you buy?`), ...pairs, `${lastA.join(' ')} vs ${lastB}`]);
}

// The <title> of a /best/<type> page: "Best headphones (2026): 6 ranked from
// expert and owner reviews". `year` is the year the page last changed.
export function bestTitle({ name, year, count }) {
  const start = `Best ${name.toLowerCase()}${year ? ` (${year})` : ''}`;
  return fitTitle([`${start}: ${count} ranked from expert and owner reviews`, `${start}: ${count} ranked by reviews`, `${start}: ${count} ranked`, start]);
}

// A meta description: as many whole sentences of `text` as fit, or the start
// of the text, cut between words with an ellipsis, if the first sentence is
// longer or the ones that fit say next to nothing.
export const MAX_DESCRIPTION_LENGTH = 155;
const MIN_DESCRIPTION_LENGTH = 60;
const ABBREVIATION = /(?:^|[\s(])(?:vs|e\.g|i\.e|approx|incl|no|dr|mr|mrs|ms|st)\.$/i;
export function metaDescription(text, max = MAX_DESCRIPTION_LENGTH) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  let end = 0;
  for (const m of clean.matchAll(/[.!?]["'”’)]*(?=\s)/g)) {
    const stop = m.index + m[0].length;
    if (stop > max) break;
    if (!ABBREVIATION.test(clean.slice(0, stop))) end = stop;
  }
  if (end >= MIN_DESCRIPTION_LENGTH) return clean.slice(0, end);
  const cut = clean.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${cut.slice(0, space > 0 ? space : max - 1).replace(/[\s,;:.(–-]+$/, '')}…`;
}

// schema.org data for a page written from other people's reviews. It is an
// Article about the product, never a Review or a Rating: the score averages
// other sites' reviews, and search engines don't allow marking that up as our
// own rating. A Product without an offer or rating of its own is refused too,
// so the products are plain Things.
export const articleLd = ({ headline, description, image, published, updated, path, about }) => ({
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline,
  description,
  ...(image ? { image: absoluteUrl(image) } : {}),
  datePublished: published,
  dateModified: updated || published,
  mainEntityOfPage: absoluteUrl(path),
  author: { '@type': 'Organization', name: SITE_NAME, url: absoluteUrl('/') },
  publisher: { '@type': 'Organization', name: SITE_NAME, url: absoluteUrl('/') },
  about: about.length === 1 ? thing(about[0]) : about.map(thing),
});
const thing = (name) => ({ '@type': 'Thing', name });
