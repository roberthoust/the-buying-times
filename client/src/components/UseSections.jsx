import { Link } from 'react-router-dom';
import { FitBadge, NotForList, UseReasons } from './UseRanking';
import styles from './UseSections.module.css';

// The "Best X for a use" rankings of a product type without separate use
// pages, as compact panels on /best/<type>, in the style of "Quick picks".
// Each panel's id is the use's slug, so links to a use land on it.
export default function UseSections({ name, uses, number }) {
  return (
    <section aria-labelledby="by-use" className={styles.box}>
      <h2 id="by-use" className={styles.heading}>Best {name} by use</h2>
      <p className={styles.dek}>
        The same {name}, ranked by how well each one suits one use, judged from what expert reviewers and owners report.
        When two fit equally well, the higher overall score goes first.
      </p>
      {uses.map((use) => (
        <section key={use.slug} id={use.slug} aria-labelledby={`${use.slug}-title`} className={styles.panel}>
          <h3 id={`${use.slug}-title`} className={styles.title}>Best for {use.for}</h3>
          <ol className={styles.list}>
            {use.picks.map((pick) => (
              <li key={pick.slug}>
                <p className={styles.pick}>
                  <Link to={`/reviews/${pick.slug}`} className={styles.name}>{pick.v.productName}</Link>
                  <FitBadge fit={pick.fit} />
                </p>
                <UseReasons pick={pick} number={number} use={use.for} />
              </li>
            ))}
          </ol>
          {use.notFor.length > 0 && (
            <>
              <h4 className={styles.notFor}>Not the best choice for {use.for}</h4>
              <NotForList items={use.notFor} number={number} />
            </>
          )}
        </section>
      ))}
    </section>
  );
}
