import { Link } from 'react-router-dom';
import ScoreBadge, { VerdictLabel } from './ScoreBadge';
import CheckPriceButton from './CheckPriceButton';
import { photo } from '../lib/photo';
import styles from './VerdictCard.module.css';

export default function VerdictCard({ v }) {
  const c = v.computed;
  return (
    <article className={styles.card}>
      <Link to={`/reviews/${v.slug}`} className={styles.link}>
        <div className={styles.imageWrap}>
          <img alt={v.imageAlt || v.productName} loading="lazy" width="400" height="300" {...photo(v.image, '240px')} />
        </div>
        <div className={styles.body}>
          <div className={styles.top}>
            <ScoreBadge score={c.score} label={c.label} size="sm" />
            <VerdictLabel label={c.label} />
          </div>
          <h3 className={styles.title}>{v.productName}</h3>
          <p className={styles.summary}>{v.verdict.summary}</p>
          <p className={styles.meta}>
            Based on {c.expertCount} expert {c.expertCount === 1 ? 'review' : 'reviews'} and {c.ownerCount} owner{' '}
            {c.ownerCount === 1 ? 'opinion' : 'opinions'}
          </p>
        </div>
      </Link>
      <div className={styles.actions}>
        <Link to={`/reviews/${v.slug}`} className={styles.read}>Read the verdict</Link>
        <CheckPriceButton amazon={v.amazon} slug={v.slug} placement="card" small label="Check price" />
      </div>
    </article>
  );
}
