import { Link } from 'react-router-dom';
import { usesFor, typeName, productRanks } from '../lib/bestUsePages';
import styles from './UseLinks.module.css';

// A row of links to "Best X for a use" rankings, on their own page or on the
// type's /best page. The words only screen readers
// hear make each link clear on its own ("Best headphones for travel").
function Row({ label, items }) {
  if (!items.length) return null;
  return (
    <div className={styles.row}>
      <span className={styles.label}>{label}</span>
      <ul className={styles.list}>
        {items.map(({ page, children }) => (
          <li key={page.slug}><Link to={page.path} className={styles.chip}>{children}</Link></li>
        ))}
      </ul>
    </div>
  );
}

// Every use ranked for one product type.
export function TypeUseLinks({ type }) {
  const name = typeName(type).toLowerCase();
  return (
    <Row
      label={`Best ${name} for:`}
      items={usesFor(type).map((page) => ({ page, children: <><span className="visually-hidden">Best {name} for </span>{page.for}</> }))}
    />
  );
}

// The uses one product is ranked for, with its position in each.
export function ProductUseRanks({ v }) {
  return (
    <Row
      label="Ranked by use:"
      items={productRanks(v.slug).map(({ page, rank, total }) => ({
        page,
        children: <><strong>#{rank}</strong> of {total} <span className="visually-hidden">in the best {typeName(page.type).toLowerCase()} </span>for {page.for}</>,
      }))}
    />
  );
}
