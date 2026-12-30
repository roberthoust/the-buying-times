import { Link } from 'react-router-dom';
import ScoreBadge, { VerdictLabel } from './ScoreBadge';
import CheckPriceButton from './CheckPriceButton';
import { AffiliateDisclosure, TransparencyNote } from './Notices';
import { citedSources } from '../lib/comparisonRefs';
import { formatDate } from '../lib/verdicts';
import { photo } from '../lib/photo';
import styles from './ComparisonArticle.module.css';

// One "X vs Y" article. `verdicts` maps each side's slug to its verdict (with
// .computed); `related` is the links shown before the sources. Used on the
// site (/compare/<a>-vs-<b>) and as the preview in /admin.
export default function ComparisonArticle({ c, verdicts, related = null }) {
  const side = { a: verdicts[c.a], b: verdicts[c.b] };
  if (!side.a || !side.b) return <p className="muted">Both products need a published verdict before this article can show.</p>;
  const sources = citedSources(c, verdicts);
  const number = Object.fromEntries(sources.map((s) => [s.ref, s.n]));
  const name = (w) => side[w].productName;
  const depends = c.winner === 'depends';

  return (
    <article className={styles.article}>
      <header className={styles.head}>
        <p className="eyebrow">Comparison</p>
        <h1>{c.headline}</h1>
        <p className="muted">Updated {formatDate(c.updated)}. Built from our two verdicts and the {sources.length} sources they cite.</p>
      </header>

      {/* Stays above the first store link on the page. */}
      <AffiliateDisclosure />

      <section className={styles.pick} aria-labelledby="best-pick">
        <h2 id="best-pick">Best pick: {depends ? 'it depends on you' : name(c.winner)}</h2>
        {depends ? (
          <div className={styles.pickSides}>
            {['a', 'b'].map((w) => {
              const reason = (w === 'a' ? c.chooseA : c.chooseB)[0];
              return (
                <div key={w}>
                  <h3>Choose the {name(w)} if</h3>
                  <p>{reason.text}<Cites refs={reason.sources} number={number} /></p>
                  <CheckPriceButton amazon={side[w].amazon} slug={side[w].slug} placement="best_pick" small />
                </div>
              );
            })}
          </div>
        ) : (
          <>
            <CheckPriceButton amazon={side[c.winner].amazon} slug={side[c.winner].slug} placement="best_pick" />
            <p className={styles.why}>{c.summary}</p>
          </>
        )}
      </section>

      <div className={styles.products}>
        {['a', 'b'].map((w) => (
          <div key={w} className={`${styles.product} ${c.winner === w ? styles.won : ''}`}>
            {c.winner === w && <span className={styles.ribbon}>Our pick</span>}
            {side[w].image && <img alt={side[w].imageAlt || name(w)} loading="lazy" width="160" height="120" {...photo(side[w].image, '160px')} />}
            <Link to={`/reviews/${side[w].slug}`} className={styles.productName}>{name(w)}</Link>
            <div className={styles.score}>
              <ScoreBadge score={side[w].computed.score} label={side[w].computed.label} size="sm" />
              <VerdictLabel label={side[w].computed.label} />
            </div>
            <CheckPriceButton amazon={side[w].amazon} slug={side[w].slug} placement="comparison" small />
          </div>
        ))}
      </div>

      {depends && <p className={styles.summary}>{c.summary}</p>}

      <div className={styles.choose}>
        {['a', 'b'].map((w) => (
          <section key={w} aria-labelledby={`choose-${w}`}>
            <h2 id={`choose-${w}`}>Choose the {name(w)} if</h2>
            <ul>
              {(w === 'a' ? c.chooseA : c.chooseB).map((x) => (
                <li key={x.text}>{x.text}<Cites refs={x.sources} number={number} /></li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <h2 className={styles.roundsTitle}>Head to head</h2>
      {c.rounds.map((r) => (
        <section key={r.heading} className={styles.round}>
          <h3>
            {r.heading}
            <span className={r.winner === 'tie' ? styles.tie : styles.roundWinner}>{r.winner === 'tie' ? 'Tie' : name(r.winner)}</span>
          </h3>
          <p>{r.text}<Cites refs={r.sources} number={number} /></p>
        </section>
      ))}

      <SpecsTable a={side.a} b={side.b} />

      <section className={styles.bottom} aria-labelledby="bottom-line">
        <h2 id="bottom-line">Bottom line</h2>
        <p>{c.bottomLine}</p>
        <p className="muted">
          Full verdicts: <Link to={`/reviews/${side.a.slug}`}>{name('a')}</Link> · <Link to={`/reviews/${side.b.slug}`}>{name('b')}</Link>
        </p>
      </section>

      {related}

      <section aria-labelledby="sources">
        <h2 id="sources">Sources</h2>
        <ol className={styles.sources}>
          {sources.map(({ ref, product, source: s }) => (
            <li key={ref} id={`source-${ref.replace(':', '-')}`}>
              <a href={s.url} {...(s.url.startsWith('#') ? {} : { target: '_blank', rel: 'noopener' })}>{s.outlet}: {s.title}</a>
              <span className="muted"> ({product}, {s.type === 'expert' ? 'expert review' : s.type === 'owner' ? 'owner' : 'specs'}; checked {formatDate(s.checked)})</span>
            </li>
          ))}
        </ol>
      </section>

      <TransparencyNote text="This comparison was written with AI from our two verdicts. Automated checks make sure its citations are sources of those verdicts, and an editor approves it before it goes live. We haven't tested these products side by side." />
    </article>
  );
}

function Cites({ refs, number }) {
  const shown = refs.filter((r) => number[r]);
  if (!shown.length) return null;
  return (
    <sup className="refs">
      {shown.map((r) => <a key={r} href={`#source-${r.replace(':', '-')}`} aria-label={`Source ${number[r]}`}>[{number[r]}]</a>)}
    </sup>
  );
}

// Only specs both verdicts list, so every row compares like with like.
function SpecsTable({ a, b }) {
  const rows = a.specs.map((s) => [s.label, s.value, b.specs.find((t) => t.label.toLowerCase() === s.label.toLowerCase())?.value]).filter((r) => r[2]);
  if (!rows.length) return null;
  return (
    <section className={styles.specs} aria-labelledby="specs">
      <h2 id="specs">Specs side by side</h2>
      <table>
        <thead><tr><th scope="col"><span className="visually-hidden">Spec</span></th><th scope="col">{a.productName}</th><th scope="col">{b.productName}</th></tr></thead>
        <tbody>{rows.map(([label, x, y]) => <tr key={label}><th scope="row">{label}</th><td>{x}</td><td>{y}</td></tr>)}</tbody>
      </table>
      <p className="muted">From each verdict&apos;s spec sources.</p>
    </section>
  );
}
