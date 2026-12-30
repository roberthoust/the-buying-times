import { Link } from 'react-router-dom';
import Seo from '../components/Seo';
import BestUseList from '../components/BestUseList';
import { getBestGuides } from '../lib/best';
import { usesByType } from '../lib/bestUsePages';
import { absoluteUrl } from '../lib/site';
import { photo } from '../lib/photo';
import styles from './Guides.module.css';

// /guides: the "Best X" guides, one per product type with enough verdicts.
export default function Guides() {
  const guides = getBestGuides();
  const byUse = usesByType();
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
                {g.verdicts.slice(0, 3).map((v) => v.image && <img key={v.slug} alt="" loading="lazy" width="64" height="64" {...photo(v.image, '64px')} />)}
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
          <p className="muted">The same products, ranked by how well they fit one use, then by verdict score. A use appears once three products fit.</p>
          <div className={styles.panels}>
            {byUse.map(({ type, pages }) => <BestUseList key={type} type={type} pages={pages} />)}
          </div>
        </section>
      )}
    </div>
  );
}
