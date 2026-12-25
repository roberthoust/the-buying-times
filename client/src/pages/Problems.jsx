import { Navigate, useParams } from 'react-router-dom';
import Seo from '../components/Seo';
import ProblemsArticle from '../components/ProblemsArticle';
import RelatedArticles from '../components/RelatedArticles';
import { getProblems } from '../lib/problems';
import { getVerdict } from '../lib/verdicts';
import { CATEGORIES, articleLd, breadcrumbLd, metaDescription, problemsTitle } from '../lib/site';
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
  const description = metaDescription(p.summary);
  return (
    <div className="page">
      <Seo
        fullTitle={problemsTitle({ productName: v.productName, brand: v.brand, topics: p.titleTopics })}
        description={description}
        path={path}
        type="article"
        image={v.image || undefined}
        jsonLd={[
          articleLd({ headline: p.headline, description, image: v.image, published: p.published, updated: p.updated, path, about: [v.productName] }),
          breadcrumbLd([
            ['Home', '/'],
            ...(cat ? [[cat.name, `/category/${v.category}`]] : []),
            [v.productName, `/reviews/${v.slug}`],
            ['Common problems', path],
          ]),
        ]}
      />
      <ProblemsArticle p={p} v={v} related={<RelatedArticles problemsPage={p} />} />
    </div>
  );
}
