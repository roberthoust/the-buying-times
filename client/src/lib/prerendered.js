// Whether the HTML the page arrived with is the page the browser is about to
// show. `page` is the path it was prerendered for (scripts/staticHtml.js).
// It isn't when the address got 404.html or the empty app, or when the product
// finder's answers are in the address: those are drawn from scratch.
const trim = (path) => path.replace(/\/+$/, '') || '/';

export function canHydrate(page, { pathname, search }) {
  if (!page || trim(pathname) !== trim(page)) return false;
  return !(page === '/finder' && search);
}
