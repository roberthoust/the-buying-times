import { Link } from 'react-router-dom';
import ScoreBadge from './ScoreBadge';
import { typeName } from '../lib/bestUsePages';
import styles from './BestUseCard.module.css';

// One "Best X for a use" page as a card: its #1 pick with photo and overall
// score, and how many products it ranks.
export default function BestUseCard({ page }) {
  const { v } = page.picks[0];
  return (
    <Link to={`/best/${page.slug}`} className={styles.card}>
      {v.image && <img src={v.image} alt={v.imageAlt || v.productName} loading="lazy" width="80" height="80" className={styles.photo} />}
      <span className={styles.body}>
        <strong className={styles.title}>Best {typeName(page.type).toLowerCase()} for {page.for}</strong>
        <span className={styles.pick}>#1: {v.productName}</span>
        <span className={styles.meta}>
          <ScoreBadge score={v.computed.score} label={v.computed.label} size="sm" />
          <span>{page.picks.length} ranked</span>
        </span>
      </span>
    </Link>
  );
}
