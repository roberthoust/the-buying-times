import { Navigate, useParams } from 'react-router-dom';
import Seo from '../components/Seo';
import ProblemsArticle from '../components/ProblemsArticle';
import { getProblems } from '../lib/problems';
import { getVerdict } from '../lib/verdicts';
import { CATEGORIES, SITE_NAME, absoluteUrl, breadcrumbLd, problemsTitle } from '../lib/site';
import PageNotFound from './PageNotFound';

// /problems/<verdict-slug>: what owners and experts report going wrong with
// one product. With no article yet, a product with a verdict goes to its verdict.
export default function Problems() {
  const { slug } = useParams();
  const p = getProblems(slug);
  const v = getVerdict(slug);
  if (!p) return v ? <Navigate to={`/reviews/${slug}`} replace /> : <PageNotFound />;

  const path = `/problems/${p.slug}`;
  const cat = CATEGORIES[v.category];
  return (
    <div className="page">
      <Seo
        fullTitle={problemsTitle({ productName: v.productName, brand: v.brand, topics: p.titleTopics })}
        description={p.summary.slice(0, 300)}
        path={path}
        type="article"
        image={v.image || undefined}
        jsonLd={[
          {
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: p.headline,
            description: p.summary,
            datePublished: p.published,
            dateModified: p.updated,
            mainEntityOfPage: absoluteUrl(path),
            author: { '@type': 'Organization', name: SITE_NAME },
            publisher: { '@type': 'Organization', name: SITE_NAME, url: absoluteUrl('/') },
            about: { '@type': 'Product', name: v.productName, brand: { '@type': 'Brand', name: v.brand } },
          },
          breadcrumbLd([
            ['Home', '/'],
            ...(cat ? [[cat.name, `/category/${v.category}`]] : []),
            [v.productName, `/reviews/${v.slug}`],
            ['Common problems', path],
          ]),
        ]}
      />
      <ProblemsArticle p={p} v={v} />
    </div>
  );
}
