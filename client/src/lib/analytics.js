// Click tracking for outbound store links, sent to Google Analytics 4.
// Sends no personal data: only which product, which page type and which
// button. Does nothing when analytics isn't loaded (blocked, or during the
// prerender), and never holds up the visit to the store.

// The event keeps the name it has had since the first "Check price" buttons,
// so earlier numbers in Google Analytics stay comparable.
export const STORE_CLICK_EVENT = 'affiliate_click';

// Which kind of page a path is, for reports ("verdicts sell more than guides?").
export function pageTypeFromPath(pathname = '/') {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/') return 'home';
  if (path.startsWith('/reviews/')) return 'verdict';
  if (path === '/reviews' || path.startsWith('/category')) return 'verdict_list';
  if (path.startsWith('/compare/')) return 'comparison';
  if (/^\/best\/[a-z0-9-]+-for-[a-z0-9-]+$/.test(path)) return 'best_use';
  if (path.startsWith('/best/')) return 'best_guide';
  if (path.startsWith('/problems/')) return 'problems';
  if (path === '/finder') return 'finder';
  if (path === '/search') return 'search';
  return 'other';
}

export function trackStoreClick({ slug, placement }) {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;
  try {
    window.gtag('event', STORE_CLICK_EVENT, {
      product: slug || 'unknown',
      placement,
      page_type: pageTypeFromPath(window.location?.pathname),
      // Sent with navigator.sendBeacon, so it still arrives after the visitor
      // has left for the store, and the link opens without waiting for it.
      transport_type: 'beacon',
    });
  } catch {
    // Analytics must never break a store link.
  }
}
