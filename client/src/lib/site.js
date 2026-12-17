// Site-wide settings shared by pages, the sitemap script and (later) the pipeline.
export const SITE_NAME = 'Buying Verdict';
export const SITE_URL = 'https://buyingverdict.com';
export const TAGLINE = 'Every review, one verdict.';
export const SITE_DESCRIPTION =
  'Buying Verdict sums up what expert reviewers and real owners say about a product, with every source linked, so you can decide fast.';
export const AMAZON_TAG = 'rhoustee-20';

export const TRANSPARENCY_NOTE =
  'This verdict was written with AI from the expert and owner reviews listed below, then checked by an editor.';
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
export const ORGANIZATION_LD = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: SITE_NAME,
  url: SITE_URL,
  logo: absoluteUrl('/web-app-manifest-512x512.png'),
  email: 'hello@buyingverdict.com',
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
