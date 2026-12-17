import { Link } from 'react-router-dom';
import { getAllVerdicts } from '../lib/verdicts';
import { getAllComparisons } from '../lib/comparisons';
import { getBestGuides } from '../lib/best';
import { hasRelated, relatedReading } from '../lib/related';
import styles from './RelatedReading.module.css';

// End-of-page links for a verdict: comparisons it is in, its "Best" guide and
// up to two other verdicts of the same type. Shows nothing when there are none.
export default function RelatedReading({ v }) {
  const r = relatedReading(v, { verdicts: getAllVerdicts(), comparisons: getAllComparisons(), guides: getBestGuides() });
  if (!hasRelated(r)) return null;
  return (
    <section className={styles.box} aria-labelledby="related">
      <h2 id="related" className={styles.heading}>Related reading</h2>
      <ul className={styles.list}>
        {r.comparisons.map((c) => (
          <li key={c.slug}>
            <span className={styles.kind}>Comparison</span>
            <Link to={`/compare/${c.slug}`}>{v.productName} vs {c.other.productName}</Link>
          </li>
        ))}
        {r.guide && (
          <li>
            <span className={styles.kind}>Best picks</span>
            <Link to={`/best/${r.guide.slug}`}>The best {r.guide.name.toLowerCase()}, ranked</Link>
            <span className="muted"> ({r.guide.verdicts.length} verdicts)</span>
          </li>
        )}
        {r.verdicts.map((x) => (
          <li key={x.slug}>
            <span className={styles.kind}>Verdict</span>
            <Link to={`/reviews/${x.slug}`}>{x.productName}</Link>
            {x.computed.score !== null && <span className="muted"> ({x.computed.score.toFixed(1)}/10, {x.computed.label})</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
