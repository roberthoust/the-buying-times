import { Link } from 'react-router-dom';
import Seo from '../components/Seo';
import BestUseCard from '../components/BestUseCard';
import { getBestGuides } from '../lib/best';
import { bestUsePagesByType, typeName } from '../lib/bestUsePages';
import { absoluteUrl } from '../lib/site';
import styles from './Guides.module.css';

// /guides: the "Best X" guides, one per product type with enough verdicts.
export default function Guides() {
  const guides = getBestGuides();
  const byUse = bestUsePagesByType();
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
      {byUse.length > 0 && (
        <section aria-labelledby="by-use" className={styles.byUse}>
          <h2 id="by-use">Best picks by use</h2>
          <p className="muted">The same products, ranked by how well they fit one use, then by verdict score. A page appears once three products fit.</p>
          {byUse.map(({ type, pages }) => (
            <div key={type}>
              <h3 className={styles.type}>{typeName(type)}</h3>
              <ul className={styles.list}>
                {pages.map((p) => <li key={p.slug}><BestUseCard page={p} /></li>)}
              </ul>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
