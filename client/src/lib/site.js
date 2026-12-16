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
      laptops: 'Laptops',
      speakers: 'Speakers',
      headphones: 'Headphones',
      earbuds: 'Earbuds',
      'e-readers': 'E-readers',
      monitors: 'Monitors',
      keyboards: 'Keyboards',
      mice: 'Mice',
      storage: 'Storage',
    },
  },
  home: { name: 'Home', subcategories: { printers: 'Printers', backpacks: 'Backpacks' } },
  kitchen: { name: 'Kitchen', subcategories: { blenders: 'Blenders', 'air-fryers': 'Air fryers' } },
};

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
