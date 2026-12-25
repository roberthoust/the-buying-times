import { Helmet } from 'react-helmet-async';
import { SITE_NAME, absoluteUrl } from '../lib/site';

// Title, description, canonical, Open Graph and Twitter tags for one page.
// jsonLd can be one schema.org object or a list of them. `title` gets the site
// name added; `path={null}` leaves out the canonical address (a page that has
// none, like the 404 page); `fullTitle` is used exactly as given (verdict pages build their own).
export default function Seo({ title, fullTitle: exactTitle, description, path = '/', image = '/images/og-default.png', type = 'website', noindex = false, jsonLd }) {
  const fullTitle = exactTitle || (title ? `${title} | ${SITE_NAME}` : `${SITE_NAME}: Every review, one verdict`);
  const url = path === null ? null : absoluteUrl(path);
  const img = image.startsWith('http') ? image : absoluteUrl(image);
  return (
    <Helmet>
      <title>{fullTitle}</title>
      {description && <meta name="description" content={description} />}
      {url && <link rel="canonical" href={url} />}
      {noindex && <meta name="robots" content="noindex" />}
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:title" content={fullTitle} />
      {description && <meta property="og:description" content={description} />}
      {url && <meta property="og:url" content={url} />}
      <meta property="og:type" content={type} />
      <meta property="og:image" content={img} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      {description && <meta name="twitter:description" content={description} />}
      <meta name="twitter:image" content={img} />
      {[].concat(jsonLd || []).map((ld) => (
        <script key={ld['@type']} type="application/ld+json">{JSON.stringify(ld)}</script>
      ))}
    </Helmet>
  );
}
