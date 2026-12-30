import { Link } from 'react-router-dom';
import ScoreBadge, { VerdictLabel } from './ScoreBadge';
import CheckPriceButton from './CheckPriceButton';
import { AffiliateDisclosure, TransparencyNote } from './Notices';
import { EXPERTS_SAW, citedProblemSources } from '../lib/problemRefs';
import { formatDate } from '../lib/verdicts';
import { photo } from '../lib/photo';
import styles from './ProblemsArticle.module.css';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// One "common problems" article. `v` is its verdict (with .computed);
// `related` is the links shown before the sources.
// Used on the site (/problems/<slug>) and as the preview in /admin.
export default function ProblemsArticle({ p, v, related = null }) {
  if (!v) return <p className="muted">The product needs a published verdict before this page can show.</p>;
  const c = v.computed;
  const sources = citedProblemSources(p, v);
  const number = Object.fromEntries(sources.map((s) => [s.id, s.n]));
  const owners = plural(c.ownerCount, 'owner opinion', 'owner opinions');

  return (
    <article className={styles.article}>
      <header className={styles.head}>
        <p className="eyebrow">Common problems</p>
        <h1>{p.headline}</h1>
        <p className="muted">
          Updated {formatDate(p.updated)}. From our <Link to={`/reviews/${v.slug}`}>{v.productName} verdict</Link>:{' '}
          {owners} and {plural(c.expertCount, 'expert review', 'expert reviews')}.
        </p>
      </header>

      <section className={styles.answer} aria-labelledby="in-short">
        <h2 id="in-short">In short</h2>
        <p>{p.summary}</p>
      </section>

      <aside className={styles.note} aria-label="Where these problems come from">
        <p>
          <strong>Where this comes from.</strong> These problems are what owners reported in YouTube comments and videos,
          plus what expert reviews noted, as collected for our verdict. They are not failure-rate statistics: counts are
          approximate and out of the {owners} we collected. We did not test the product ourselves.
        </p>
      </aside>

      {p.problems.map((x, i) => (
        <section key={x.heading} className={styles.problem} aria-labelledby={`problem-${i}`}>
          <h2 id={`problem-${i}`}>{x.heading}</h2>
          <p>{x.text}<Cites ids={x.sources} number={number} /></p>
          <dl className={styles.facts}>
            <div>
              <dt>Owners</dt>
              <dd>{x.owners ? `${x.owners}, out of ${owners}` : `No count given, out of ${owners}`}</dd>
            </div>
            <div>
              <dt>Matters to</dt>
              <dd>{x.whoItMatters}</dd>
            </div>
            <div>
              <dt>Experts</dt>
              <dd>{EXPERTS_SAW[x.experts]}{x.expertNote ? `: ${x.expertNote}` : '.'}</dd>
            </div>
          </dl>
        </section>
      ))}

      <section className={styles.bottom} aria-labelledby="bottom-line">
        <h2 id="bottom-line">Bottom line</h2>
        <p>{p.bottomLine}</p>
        <div className={styles.product}>
          {v.image && <img alt={v.imageAlt || v.productName} loading="lazy" width="120" height="90" {...photo(v.image, '120px')} />}
          <div className={styles.productText}>
            <Link to={`/reviews/${v.slug}`} className={styles.productName}>{v.productName}: read the full verdict</Link>
            <div className={styles.score}>
              <ScoreBadge score={c.score} label={c.label} size="sm" />
              <VerdictLabel label={c.label} />
            </div>
            <CheckPriceButton amazon={v.amazon} slug={v.slug} placement="problems_end" small />
          </div>
        </div>
        <AffiliateDisclosure />
      </section>

      {related}

      <section aria-labelledby="sources">
        <h2 id="sources">Sources</h2>
        <ol className={styles.sources}>
          {sources.map(({ id, source: s }) => (
            <li key={id} id={`source-${id}`}>
              <a href={s.url} {...(s.url.startsWith('#') ? {} : { target: '_blank', rel: 'noopener' })}>{s.outlet}: {s.title}</a>
              <span className="muted"> ({s.type === 'expert' ? 'expert review' : s.type === 'owner' ? 'owner' : 'specs'}; checked {formatDate(s.checked)})</span>
            </li>
          ))}
        </ol>
      </section>

      <TransparencyNote text="This page was written with AI from our verdict's owner reports and expert reviews, listed above. Automated checks make sure its citations and owner counts match that verdict, and an editor approves it before it goes live." />
    </article>
  );
}

function Cites({ ids, number }) {
  const shown = ids.filter((id) => number[id]);
  if (!shown.length) return null;
  return (
    <sup className="refs">
      {shown.map((id) => <a key={id} href={`#source-${id}`} aria-label={`Source ${number[id]}`}>[{number[id]}]</a>)}
    </sup>
  );
}
