import { Link, Navigate, useParams } from 'react-router-dom';
import Seo from '../components/Seo';
import ComparisonArticle from '../components/ComparisonArticle';
import { getAllComparisons, getComparison, sidesOf } from '../lib/comparisons';
import { absoluteUrl, SITE_NAME } from '../lib/site';
import styles from './Compare.module.css';

// /compare            -> every published comparison article
// /compare/<a>-vs-<b> -> one article. The same pair written the other way
// round goes to the article; a pair nobody has written up goes to the list.
export default function Compare() {
  const { pair } = useParams();
  if (!pair) return <CompareIndex />;

  const c = getComparison(pair) || getAllComparisons().find((x) => `${x.b}-vs-${x.a}` === pair);
  if (!c) return <Navigate to="/compare" replace />;
  if (c.slug !== pair) return <Navigate to={`/compare/${c.slug}`} replace />;

  const verdicts = sidesOf(c);
  const path = `/compare/${c.slug}`;
  return (
    <div className="page">
      <Seo
        title={`${verdicts[c.a].productName} vs ${verdicts[c.b].productName}`}
        description={c.summary}
        path={path}
        type="article"
        image={verdicts[c.a].image || undefined}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: c.headline,
          description: c.summary,
          datePublished: c.published,
          dateModified: c.updated,
          mainEntityOfPage: absoluteUrl(path),
          publisher: { '@type': 'Organization', name: SITE_NAME, url: absoluteUrl('/') },
          about: [verdicts[c.a], verdicts[c.b]].map((v) => ({ '@type': 'Product', name: v.productName, brand: { '@type': 'Brand', name: v.brand } })),
        }}
      />
      <ComparisonArticle c={c} verdicts={verdicts} />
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
          {all.map((c) => {
            const v = sidesOf(c);
            return (
              <li key={c.slug}>
                <Link to={`/compare/${c.slug}`} className={styles.card}>
                  <span className={styles.pair}>
                    {[v[c.a], v[c.b]].map((x) => x.image && <img key={x.slug} src={x.image} alt="" loading="lazy" width="72" height="72" />)}
                  </span>
                  <span>
                    <strong>{v[c.a].productName} vs {v[c.b].productName}</strong>
                    <span className={styles.headline}>{c.summary}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="muted">The first comparisons are on their way. Meanwhile, browse <Link to="/reviews">all verdicts</Link>.</p>
      )}
    </div>
  );
}
