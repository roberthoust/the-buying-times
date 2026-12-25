import { Link, Navigate, useParams } from 'react-router-dom';
import Seo from '../components/Seo';
import ComparisonArticle from '../components/ComparisonArticle';
import RelatedArticles from '../components/RelatedArticles';
import { getAllComparisons, getComparison, sidesOf } from '../lib/comparisons';
import ComparisonCard from '../components/ComparisonCard';
import { articleLd, comparisonTitle, metaDescription } from '../lib/site';
import PageNotFound from './PageNotFound';
import styles from './Compare.module.css';

// /compare            -> every published comparison article
// /compare/<a>-vs-<b> -> one article. The same pair written the other way
// round goes to the article; a pair nobody has written up is a 404.
export default function Compare() {
  const { pair } = useParams();
  if (!pair) return <CompareIndex />;

  const c = getComparison(pair) || getAllComparisons().find((x) => `${x.b}-vs-${x.a}` === pair);
  if (!c) return <PageNotFound />;
  if (c.slug !== pair) return <Navigate to={`/compare/${c.slug}`} replace />;

  const verdicts = sidesOf(c);
  const path = `/compare/${c.slug}`;
  const description = metaDescription(c.summary);
  return (
    <div className="page">
      <Seo
        fullTitle={comparisonTitle(verdicts[c.a], verdicts[c.b])}
        description={description}
        path={path}
        type="article"
        image={verdicts[c.a].image || undefined}
        jsonLd={articleLd({
          headline: c.headline,
          description,
          image: verdicts[c.a].image,
          published: c.published,
          updated: c.updated,
          path,
          about: [verdicts[c.a].productName, verdicts[c.b].productName],
        })}
      />
      <ComparisonArticle c={c} verdicts={verdicts} related={<RelatedArticles comparison={c} />} />
    </div>
  );
}

function CompareIndex() {
  const all = getAllComparisons();
  return (
    <div className="page">
      <Seo title="Comparisons" description="Head-to-head comparisons of popular products, built from our verdicts: who each one suits, where they differ, and which to buy." path="/compare" />
      <header className={styles.head}>
        <p className="eyebrow">Comparisons</p>
        <h1>Which one should you buy?</h1>
        <p className="muted">Head-to-head articles built from our verdicts, with every claim linked to its source.</p>
      </header>
      {all.length ? (
        <ul className={styles.list}>
          {all.map((c) => (
            <li key={c.slug}><ComparisonCard c={c} /></li>
          ))}
        </ul>
      ) : (
        <p className="muted">The first comparisons are on their way. Meanwhile, browse <Link to="/reviews">all verdicts</Link>.</p>
      )}
    </div>
  );
}
