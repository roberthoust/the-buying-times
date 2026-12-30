import { Link, useSearchParams } from 'react-router-dom';
import Seo from '../components/Seo';
import ScoreBadge, { VerdictLabel } from '../components/ScoreBadge';
import CheckPriceButton from '../components/CheckPriceButton';
import { AffiliateDisclosure } from '../components/Notices';
import { getAllVerdicts } from '../lib/verdicts';
import { getBestGuide } from '../lib/best';
import { PRIORITIES, findProducts, finderTypes } from '../lib/finder';
import { subcategoryName, categoryOf } from '../lib/site';
import mapping from '../data/finder.json';
import { shownUseFor } from '../lib/bestUsePages';
import { getUseFits } from '../lib/useFit';
import { FIT_LABELS } from '../lib/useFitSchema';
import { photo } from '../lib/photo';
import styles from './Finder.module.css';

const nameOf = (sub) => subcategoryName(categoryOf(sub), sub) || sub;

// /finder: three questions, then the 1 to 3 verdicts that fit. Every answer is
// a link (?type=&use=&priority=), so a result can be shared and the Back
// button steps back through the answers.
export default function Finder() {
  const [params] = useSearchParams();
  const verdicts = getAllVerdicts();
  const types = finderTypes(mapping, getUseFits(), verdicts);
  const type = types.find((t) => t.slug === params.get('type'));
  const use = type?.uses.find((u) => u.id === params.get('use'));
  const priority = PRIORITIES.find((p) => p.id === params.get('priority')) || (use ? PRIORITIES[0] : null);
  const results = type && use ? findProducts(mapping, getUseFits(), verdicts, { type: type.slug, use: use.id, priority: priority.id }) : [];
  const guide = type ? getBestGuide(type.slug) : null;
  const href = (next) => {
    const p = new URLSearchParams({ ...(type ? { type: type.slug } : {}), ...(use ? { use: use.id } : {}), ...(params.get('priority') ? { priority: params.get('priority') } : {}), ...next });
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    return `/finder?${p}`;
  };

  return (
    <div className="page">
      <Seo title="Product finder" description="Answer three quick questions and see the products our verdicts say fit you best." path="/finder" />
      <header className={styles.head}>
        <p className="eyebrow">Product finder</p>
        <h1>Find the right one in three questions</h1>
        <p className="muted">Picks come from our published verdicts only: for each use, our AI read each product&apos;s expert reviews and owner opinions and rated how well it fits; every reason must cite that product&apos;s own sources, and an editor approves each ranking. Products we haven&apos;t reviewed aren&apos;t included. We don&apos;t show prices, so there is no &ldquo;best value&rdquo; option.</p>
      </header>

      <section className={styles.step} aria-labelledby="step-type">
        <h2 id="step-type"><span className={styles.num}>1</span> What are you shopping for?</h2>
        <div className={styles.options}>
          {types.map((t) => (
            <Link key={t.slug} to={href({ type: t.slug, use: '', priority: '' })} className={t === type ? styles.optionOn : styles.option} aria-current={t === type ? 'true' : undefined}>
              {nameOf(t.slug)} <span className={styles.count}>{t.count}</span>
            </Link>
          ))}
        </div>
      </section>

      {type && (
        <section className={styles.step} aria-labelledby="step-use">
          <h2 id="step-use"><span className={styles.num}>2</span> {type.question}</h2>
          <div className={styles.options}>
            {type.uses.map((u) => (
              <Link key={u.id} to={href({ use: u.id })} className={u === use ? styles.optionOn : styles.option} aria-current={u === use ? 'true' : undefined}>{u.label}</Link>
            ))}
          </div>
        </section>
      )}

      {use && (
        <section className={styles.step} aria-labelledby="step-priority">
          <h2 id="step-priority"><span className={styles.num}>3</span> What matters most?</h2>
          <div className={styles.options}>
            {PRIORITIES.map((p) => (
              <Link key={p.id} to={href({ priority: p.id })} className={p === priority ? styles.optionOn : styles.option} aria-current={p === priority ? 'true' : undefined}>{p.label}</Link>
            ))}
          </div>
          <p className={styles.explain}>{priority.explain}</p>
        </section>
      )}

      {use && (
        <section className={styles.results} aria-labelledby="matches" aria-live="polite">
          <h2 id="matches">{results.length === 1 ? 'Our match' : `Our top ${results.length} matches`}</h2>
          {results.length > 0 && <AffiliateDisclosure />}
          {results.length === 0 && (
            <p>Nothing we&apos;ve published fits this well yet.{guide && <> See <Link to={`/best/${guide.slug}`}>the best {guide.name.toLowerCase()}, ranked</Link> instead.</>}</p>
          )}
          <ol className={styles.list}>
            {results.map(({ v, fit, reason }, i) => (
              <li key={v.slug} className={styles.card}>
                {v.image && <img alt={v.imageAlt || v.productName} loading="lazy" width="120" height="90" {...photo(v.image, '120px')} />}
                <div className={styles.cardBody}>
                  <p className={styles.rank}>#{i + 1}</p>
                  <h3><Link to={`/reviews/${v.slug}`}>{v.productName}</Link></h3>
                  <div className={styles.score}>
                    <ScoreBadge score={v.computed.score} label={v.computed.label} size="sm" />
                    <VerdictLabel label={v.computed.label} />
                    {priority.id === 'owners' && typeof v.owners.positiveShare === 'number' && <span className="muted">{v.owners.positiveShare}% of owner opinions positive</span>}
                  </div>
                  <p className={styles.bestFor}><strong>{FIT_LABELS[fit]}:</strong> {reason}</p>
                  <div className={styles.actions}>
                    <Link to={`/reviews/${v.slug}`}>Read the verdict</Link>
                    <CheckPriceButton amazon={v.amazon} slug={v.slug} placement="finder" small label="Check price" />
                  </div>
                </div>
              </li>
            ))}
          </ol>
          {type && use && shownUseFor(type.slug, use.id) && (
            <p><Link to={shownUseFor(type.slug, use.id).path}>See all picks for {shownUseFor(type.slug, use.id).for}, with their sources →</Link></p>
          )}
          {results.length === 1 && <p className="muted">Only one product we&apos;ve reviewed fits this use well. {guide && <>Compare it with the rest in <Link to={`/best/${guide.slug}`}>the best {guide.name.toLowerCase()}</Link>.</>}</p>}
        </section>
      )}
    </div>
  );
}
