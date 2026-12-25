import { Link } from 'react-router-dom';
import ScoreBadge from './ScoreBadge';
import { typeName } from '../lib/bestUsePages';
import styles from './BestUseList.module.css';

// One product type's "Best X for a use" pages as a panel of compact rows, in
// the style of "Quick picks" on /best/<type>: the top pick's photo and overall
// score, and how many products the page ranks.
export default function BestUseList({ type, pages }) {
  const name = typeName(type);
  return (
    <div className={styles.panel}>
      <h3 className={styles.title}>{name}</h3>
      <ul className={styles.list}>
        {pages.map((page) => {
          const { v } = page.picks[0];
          return (
            <li key={page.slug}>
              <Link to={`/best/${page.slug}`} className={styles.row}>
                {v.image && <img src={v.image} alt={v.imageAlt || v.productName} loading="lazy" width="48" height="48" className={styles.photo} />}
                <span className={styles.text}>
                  <span className={styles.name}>Best {name.toLowerCase()} for {page.for}</span>
                  <span className={styles.sub}>{page.picks.length} ranked · top pick: {v.productName}</span>
                </span>
                <ScoreBadge score={v.computed.score} label={v.computed.label} size="sm" />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
