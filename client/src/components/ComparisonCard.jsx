import { Link } from 'react-router-dom';
import { sidesOf } from '../lib/comparisons';
import { photo } from '../lib/photo';
import styles from './ComparisonCard.module.css';

// One comparison article as a card: both product photos, "A vs B" and the summary.
// Used on /compare and on the home page.
export default function ComparisonCard({ c }) {
  const v = sidesOf(c);
  return (
    <Link to={`/compare/${c.slug}`} className={styles.card}>
      <span className={styles.pair}>
        {[v[c.a], v[c.b]].map((x) => x.image && <img key={x.slug} alt="" loading="lazy" width="72" height="72" {...photo(x.image, '72px')} />)}
      </span>
      <span>
        <strong>{v[c.a].productName} vs {v[c.b].productName}</strong>
        <span className={styles.headline}>{c.summary}</span>
      </span>
    </Link>
  );
}
