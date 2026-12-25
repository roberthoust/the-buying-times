import { Link } from 'react-router-dom';
import Seo from '../components/Seo';
import { getBestGuides } from '../lib/best';
import { getBestUsePages } from '../lib/bestUsePages';
import { categoryOf, subcategoryName } from '../lib/site';
import { absoluteUrl } from '../lib/site';
import styles from './Guides.module.css';

// /guides: the "Best X" guides, one per product type with enough verdicts.
export default function Guides() {
  const guides = getBestGuides();
  return (
    <div className="page">
      <Seo
        title="Buying guides"
        description="The best products in each category we cover, ranked by verdict score and built from expert reviews and owner opinions."
        path="/guides"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: 'Buying guides',
          itemListElement: guides.map((g, i) => ({ '@type': 'ListItem', position: i + 1, name: `Best ${g.name.toLowerCase()}`, url: absoluteUrl(`/best/${g.slug}`) })),
        }}
      />
      <header className={styles.head}>
        <p className="eyebrow">Buying guides</p>
        <h1>Best picks</h1>
        <p className="muted">Every product we&apos;ve rated in a category, ranked by verdict score, with who each one is best for. A new guide appears once we&apos;ve rated two products of a kind.</p>
      </header>
      <ul className={styles.list}>
        {guides.map((g) => (
          <li key={g.slug}>
            <Link to={`/best/${g.slug}`} className={styles.card}>
              <span className={styles.thumbs}>
                {g.verdicts.slice(0, 3).map((v) => v.image && <img key={v.slug} src={v.image} alt="" loading="lazy" width="64" height="64" />)}
              </span>
              <span>
                <strong>The best {g.name.toLowerCase()}</strong>
                <span className={styles.sub}>{g.verdicts.length} ranked · highest score: {g.verdicts[0].productName}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {getBestUsePages().length > 0 && (
        <section aria-labelledby="by-use" className={styles.byUse}>
          <h2 id="by-use">By use</h2>
          <p className="muted">Picks for one job, from verdicts that list it under &ldquo;Best for&rdquo;. A page appears once three of our verdicts fit.</p>
          <ul className={styles.useList}>
            {getBestUsePages().map((p) => (
              <li key={p.slug}>
                <Link to={`/best/${p.slug}`}>Best {(subcategoryName(categoryOf(p.type), p.type) || p.type).toLowerCase()} for {p.for}</Link>
                <span className="muted"> · {p.picks.length} picks</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
