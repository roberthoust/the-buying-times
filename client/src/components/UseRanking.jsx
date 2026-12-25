import { Link } from 'react-router-dom';
import { TransparencyNote } from './Notices';
import { formatDate } from '../lib/verdicts';
import { FIT_LABELS } from '../lib/useFitSchema';
import styles from './UseRanking.module.css';

// Parts shared by the two places a "Best X for a use" ranking is shown: its
// own page (pages/BestUse.jsx) and a section of /best/<type> (UseSections.jsx).
// `number` and `sources` come from numberUseSources() in lib/bestUse.js.

// Links to the numbered source list; ids are those of the product's own verdict.
export function UseRefs({ slug, ids, number }) {
  const shown = ids.filter((id) => number[`${slug}-${id}`]);
  return (
    <sup className="refs">
      {shown.map((id) => (
        <a key={id} href={`#source-${slug}-${id}`} aria-label={`Source ${number[`${slug}-${id}`]}`}>[{number[`${slug}-${id}`]}]</a>
      ))}
    </sup>
  );
}

export function FitBadge({ fit }) {
  return <span className={`${styles.fitBadge} ${fit >= 4 ? styles.strong : ''}`}>{FIT_LABELS[fit]}</span>;
}

// Why one product fits, and its weak spot for this use.
export function UseReasons({ pick, number, use }) {
  const { v, reasons, weakSpot } = pick;
  return (
    <>
      <ul className={styles.reasons}>
        {reasons.map((r) => <li key={r.text}>{r.text}<UseRefs slug={v.slug} ids={r.sources} number={number} /></li>)}
      </ul>
      <p className={styles.weak}><strong>Weak spot for {use}:</strong> {weakSpot.text}<UseRefs slug={v.slug} ids={weakSpot.sources} number={number} /></p>
    </>
  );
}

// The products rated a weak or poor fit for the use.
export function NotForList({ items, number }) {
  return (
    <ul className={styles.notFor}>
      {items.map(({ v, fit, weakSpot }) => (
        <li key={v.slug}>
          <Link to={`/reviews/${v.slug}`}>{v.productName}</Link> <span className="muted">({FIT_LABELS[fit].toLowerCase()})</span>: {weakSpot.text}
          <UseRefs slug={v.slug} ids={weakSpot.sources} number={number} />
        </li>
      ))}
    </ul>
  );
}

export function RankingNote({ products, many = false }) {
  const [subject, verb] = many ? ['These rankings by use', 'were'] : ['This ranking', 'was'];
  return <TransparencyNote text={`${subject} ${verb} written with AI from the expert reviews and owner opinions behind our verdicts. Automated checks make sure every reason cites its product's own sources, and an editor approves each ranking before it goes live. We haven't tested these ${products} ourselves.`} />;
}

export function UseSources({ sources, children }) {
  return (
    <section aria-labelledby="sources" className={styles.sources}>
      <h2 id="sources">Sources</h2>
      <ol>
        {sources.map(({ key, source: s, product }) => (
          <li key={key} id={`source-${key}`}>
            <a href={s.url} {...(s.url.startsWith('#') ? {} : { target: '_blank', rel: 'noopener' })}>{s.outlet}: {s.title}</a>
            <span className="muted"> ({product}; checked {formatDate(s.checked)})</span>
          </li>
        ))}
      </ol>
      {children}
    </section>
  );
}
