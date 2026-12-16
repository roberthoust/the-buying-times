import { Link } from 'react-router-dom';
import ScoreBadge, { VerdictLabel } from './ScoreBadge';
import styles from './VerdictCard.module.css';

export default function VerdictCard({ v }) {
  const c = v.computed;
  return (
    <Link to={`/reviews/${v.slug}`} className={styles.card}>
      <div className={styles.imageWrap}>
        <img src={v.image} alt={v.imageAlt || v.productName} loading="lazy" width="400" height="300" />
      </div>
      <div className={styles.body}>
        <div className={styles.top}>
          <ScoreBadge score={c.score} label={c.label} size="sm" />
          <VerdictLabel label={c.label} preliminary={c.preliminary} />
        </div>
        <h3 className={styles.title}>{v.productName}</h3>
        <p className={styles.summary}>{v.verdict.summary}</p>
        <p className={styles.meta}>
          Based on {c.expertCount} expert {c.expertCount === 1 ? 'review' : 'reviews'} and {c.ownerCount} owner{' '}
          {c.ownerCount === 1 ? 'opinion' : 'opinions'}
        </p>
      </div>
    </Link>
  );
}
