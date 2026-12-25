import { Link } from 'react-router-dom';
import { getAllVerdicts } from '../lib/verdicts';
import { getAllComparisons } from '../lib/comparisons';
import { getAllProblems } from '../lib/problems';
import { relatedToComparison, relatedToProblems } from '../lib/related';
import styles from './RelatedReading.module.css';

const published = () => ({ verdicts: getAllVerdicts(), comparisons: getAllComparisons(), problems: getAllProblems() });

// "Related reading" near the end of a comparison (`comparison`) or a problems
// page (`problemsPage`). Shows nothing when there is nothing to link.
export default function RelatedArticles({ comparison, problemsPage }) {
  const r = comparison ? relatedToComparison(comparison, published()) : relatedToProblems(problemsPage, published());
  if (!r.problems.length && !r.comparisons.length) return null;
  return (
    <section className={styles.box} aria-labelledby="related">
      <h2 id="related" className={styles.heading}>Related reading</h2>
      <ul className={styles.list}>
        {r.problems.map((v) => (
          <li key={v.slug}>
            <span className={styles.kind}>Problems</span>
            <Link to={`/problems/${v.slug}`}>Common {v.productName} problems owners report</Link>
          </li>
        ))}
        {r.comparisons.map((c) => (
          <li key={c.slug}>
            <span className={styles.kind}>Comparison</span>
            <Link to={`/compare/${c.slug}`}>{c.a.productName} vs {c.b.productName}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
