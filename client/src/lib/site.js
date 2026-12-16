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
      monitors: 'Monitors',
      keyboards: 'Keyboards',
      mice: 'Mice',
      storage: 'Storage',
    },
  },
  home: { name: 'Home', subcategories: { printers: 'Printers', backpacks: 'Backpacks' } },
  kitchen: { name: 'Kitchen', subcategories: { blenders: 'Blenders', 'air-fryers': 'Air fryers' } },
};

export const absoluteUrl = (path = '/') => `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;

// Amazon link for a product. With an ASIN we build the link ourselves so the
// tag is always ours; otherwise we use the saved Associates link as-is.
export function amazonLink(amazon = {}) {
  if (amazon.asin) return `https://www.amazon.com/dp/${amazon.asin}?tag=${AMAZON_TAG}`;
  return amazon.url || null;
}
