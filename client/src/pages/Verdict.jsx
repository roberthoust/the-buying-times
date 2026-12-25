import { useParams, Link, Navigate } from 'react-router-dom';
import Seo from '../components/Seo';
import ScoreBadge, { VerdictLabel } from '../components/ScoreBadge';
import Refs from '../components/Refs';
import CheckPriceButton from '../components/CheckPriceButton';
import StickyPriceBar from '../components/StickyPriceBar';
import { ProductUseRanks } from '../components/UseLinks';
import RelatedReading from '../components/RelatedReading';
import { AffiliateDisclosure, TransparencyNote } from '../components/Notices';
import { getVerdict, getLegacyTitle, formatDate, scoreBasis, pendingReplacement, redirectFor } from '../lib/verdicts';
import { bestGuideFor } from '../lib/best';
import { comparisonsFor, otherSide } from '../lib/comparisons';
import { getProblems } from '../lib/problems';
import { MIN_OWNER_OPINIONS } from '../lib/score';
import { CATEGORIES, SITE_NAME, absoluteUrl, breadcrumbLd, subcategoryName, verdictTitle } from '../lib/site';
import LegacyReview from './LegacyReview';
import PageNotFound from './PageNotFound';
import styles from './Verdict.module.css';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;


function ClaimList({ items, index, className }) {
  return (
    <ul className={className}>
      {items.map((item) => (
        <li key={item.text}>
          {item.text}
          <Refs ids={item.sources} index={index} />
        </li>
      ))}
    </ul>
  );
}

export default function Verdict() {
  const { slug } = useParams();
  const v = getVerdict(slug);
  if (!v) {
    const to = redirectFor(slug);
    if (to) return <Navigate to={to} replace />;
    const legacyTitle = getLegacyTitle(slug);
    return legacyTitle ? <LegacyReview title={legacyTitle} slug={slug} replacing={pendingReplacement(slug)} /> : <PageNotFound />;
  }

  const c = v.computed;
  const index = Object.fromEntries(v.sources.map((s, i) => [s.id, i + 1]));
  const expertScores = Object.fromEntries(c.experts.map((e) => [e.id, e.value]));
  const cat = CATEGORIES[v.category];
  const subName = cat ? subcategoryName(v.category, v.subcategory) : null;
  const path = `/reviews/${v.slug}`;
  const evidence = `Based on ${plural(c.expertCount, 'expert review', 'expert reviews')} and ${plural(c.ownerCount, 'owner opinion', 'owner opinions')}`;
  const description = `${v.productName} verdict: ${v.verdict.summary}`.slice(0, 300);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Review',
    name: `${v.productName} verdict`,
    url: absoluteUrl(path),
    datePublished: v.published,
    dateModified: v.updated,
    author: { '@type': 'Organization', name: SITE_NAME },
    publisher: { '@type': 'Organization', name: SITE_NAME },
    reviewBody: v.verdict.summary,
    itemReviewed: { '@type': 'Product', name: v.productName, brand: { '@type': 'Brand', name: v.brand }, image: absoluteUrl(v.image) },
    ...(!c.preliminary && c.score !== null
      ? { reviewRating: { '@type': 'Rating', ratingValue: c.score, bestRating: 10, worstRating: 0 } }
      : {}),
  };

  const breadcrumbs = breadcrumbLd([
    ['Home', '/'],
    ...(cat ? [[cat.name, `/category/${v.category}`]] : []),
    [v.productName, path],
  ]);

  return (
    <article className={`page ${styles.article}`}>
      <Seo fullTitle={verdictTitle({ productName: v.productName, brand: v.brand, score: c.score, label: c.label })} description={description} path={path} image={v.image} type="article" jsonLd={[jsonLd, breadcrumbs]} />

      {/* 1. Headline, image, price button */}
      <header className={styles.header}>
        <div className={styles.headText}>
          <p className="eyebrow">
            <Link to={`/category/${v.category}`}>{cat?.name}</Link>
            {subName && (
              <>
                {' / '}
                <Link to={`/category/${v.category}/${v.subcategory}`}>{subName}</Link>
              </>
            )}
          </p>
          <h1>{v.productName}: the verdict</h1>
          <p className={styles.meta}>
            {evidence} · Updated {formatDate(v.updated)}
          </p>
          <AffiliateDisclosure />
          <CheckPriceButton amazon={v.amazon} slug={v.slug} placement="header" id="price-top" />
          <p className={styles.priceNote}>Prices change often, so we link to Amazon for the current price.</p>
        </div>
        <div className={styles.headImage}>
          <img src={v.image} alt={v.imageAlt || v.productName} width="560" height="420" />
          {v.imageCredit && <p className={styles.imageCredit}>{v.imageCredit}</p>}
        </div>
      </header>

      <TransparencyNote />

      {/* 2. The Verdict box */}
      <section className={styles.verdictBox} aria-labelledby="verdict-heading">
        <div className={styles.verdictScore}>
          <ScoreBadge score={c.score} label={c.label} size="lg" />
          <p className={styles.scoreCaption}>
            <VerdictLabel label={c.label} />
            {c.preliminary && <span className={styles.scoreBasis}>Expert score</span>}
          </p>
        </div>
        <div className={styles.verdictBody}>
          <h2 id="verdict-heading">The Verdict</h2>
          <p className={styles.verdictLine}>{v.verdict.summary}</p>
          <div className={styles.fitGrid}>
            <div>
              <h4>Best for</h4>
              <ClaimList items={v.verdict.bestFor} index={index} className={styles.fitList} />
            </div>
            <div>
              <h4>Skip it if</h4>
              <ClaimList items={v.verdict.skipIf} index={index} className={styles.fitList} />
            </div>
          </div>
          <ProductUseRanks v={v} />
          <p className={styles.evidence}>{evidence}.</p>
          <div className={styles.verdictCta}>
            <CheckPriceButton amazon={v.amazon} slug={v.slug} placement="verdict_box" label="See today's price on Amazon" />
          </div>
          {c.preliminary && (
            <p className={styles.prelimNote}>
              Owner opinions are still coming in ({c.ownerCount} of the {MIN_OWNER_OPINIONS} we need), so this score is
              based on expert reviews for now.{' '}
              <Link to="/how-we-make-verdicts#score">How the score works</Link>
            </p>
          )}
        </div>
      </section>

      <div className={styles.columns}>
        <div className={styles.main}>
          {/* 3. What experts say */}
          <section className={styles.section} aria-labelledby="experts">
            <h2 id="experts">What experts say</h2>
            <p>{v.experts.summary}</p>
            {v.experts.points.map((p) => (
              <div key={p.heading} className={styles.point}>
                <h3>{p.heading}</h3>
                <p>
                  {p.text}
                  <Refs ids={p.sources} index={index} />
                </p>
              </div>
            ))}
            <table className={styles.table}>
              <caption className="visually-hidden">Expert scores</caption>
              <thead>
                <tr><th scope="col">Review</th><th scope="col">Score (0-10)</th><th scope="col">How we got it</th></tr>
              </thead>
              <tbody>
                {v.sources.filter((s) => s.type === 'expert').map((s) => (
                  <tr key={s.id}>
                    <td><a href={s.url} target="_blank" rel="noopener">{s.outlet}</a></td>
                    <td className={styles.num}>{expertScores[s.id]?.toFixed(1) ?? '–'}</td>
                    <td className="muted">{scoreBasis(s.score)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* 4. What owners say */}
          <section className={styles.section} aria-labelledby="owners">
            <h2 id="owners">What owners say</h2>
            <p>{v.owners.summary}</p>
            <div className={styles.ownerStats}>
              <div><strong>{c.ownerCount}</strong><span>owner {c.ownerCount === 1 ? 'opinion' : 'opinions'}</span></div>
              <div>
                <strong>{typeof v.owners.positiveShare === 'number' ? `${v.owners.positiveShare}%` : '–'}</strong>
                <span>positive{typeof v.owners.positiveShare === 'number' ? '' : ' (not enough data yet)'}</span>
              </div>
            </div>
            <div className={styles.fitGrid}>
              <div>
                <h4>Top praise</h4>
                <ClaimList items={v.owners.praises} index={index} className={styles.plusList} />
              </div>
              <div>
                <h4>Top complaints</h4>
                <ClaimList items={v.owners.complaints} index={index} className={styles.minusList} />
              </div>
            </div>
            {v.owners.problemsOverTime?.length > 0 && (
              <>
                <h3>Common problems over time</h3>
                <ClaimList items={v.owners.problemsOverTime} index={index} />
              </>
            )}
            {getProblems(v.slug) && (
              <p className={styles.problemsLink}>
                <Link to={`/problems/${v.slug}`}>Read every common {v.productName} problem owners report, and who it matters to →</Link>
              </p>
            )}
          </section>

          {/* After experts and owners: the natural moment to decide */}
          {(v.amazon?.asin || v.amazon?.url) && (
            <div className={styles.inlineCta}>
              <div>
                <strong>Made up your mind?</strong>
                <span className="muted"> Amazon shows the current price, delivery date and return window.</span>
              </div>
              <CheckPriceButton amazon={v.amazon} slug={v.slug} placement="after_owners" small />
            </div>
          )}

          {v.editorNotes && (
            <section className={`${styles.section} ${styles.editor}`} id="editor-notes" aria-labelledby="editor">
              <h2 id="editor">From our editor, who owns one</h2>
              <p className="muted">{v.editorNotes.intro} These are first-hand notes, not an AI summary.</p>
              {v.editorNotes.sections.map((s) => (
                <div key={s.heading} className={styles.point}>
                  <h3>{s.heading}</h3>
                  <p>{s.text}</p>
                </div>
              ))}
            </section>
          )}

          {/* 5. Where they disagree */}
          {v.disagreements?.length > 0 && (
            <section className={styles.section} aria-labelledby="disagree">
              <h2 id="disagree">Where they disagree</h2>
              {v.disagreements.map((d) => (
                <div key={d.topic} className={styles.point}>
                  <h3>{d.topic}</h3>
                  <p>
                    {d.text}
                    <Refs ids={d.sources} index={index} />
                  </p>
                </div>
              ))}
            </section>
          )}
        </div>

        <aside className={styles.side}>
          {/* 6. Specs and alternatives */}
          <section className={styles.card} aria-labelledby="specs">
            <h2 id="specs" className={styles.sideHeading}>Specs</h2>
            <dl className={styles.specs}>
              {v.specs.map((s) => (
                <div key={s.label}>
                  <dt>{s.label}</dt>
                  <dd>
                    {s.value}
                    <Refs ids={[s.source]} index={index} />
                  </dd>
                </div>
              ))}
            </dl>
          </section>
          <section className={styles.card} aria-labelledby="alts">
            <h2 id="alts" className={styles.sideHeading}>Alternatives to consider</h2>
            {v.alternatives.map((a) => {
              // Linked only while that verdict is published, so a link never 404s.
              const ours = a.slug && getVerdict(a.slug);
              return (
                <div key={a.name} className={styles.alt}>
                  <h3>{ours ? <Link to={`/reviews/${a.slug}`}>{a.name}</Link> : a.name}</h3>
                  <p>
                    {a.text}
                    <Refs ids={a.sources} index={index} />
                  </p>
                  {(ours || a.asin) && (
                    <div className={styles.altLinks}>
                      {ours && (
                        <Link to={`/reviews/${a.slug}`} className={styles.altVerdict}>
                          Read our verdict ({ours.computed.score !== null ? `${ours.computed.score.toFixed(1)}/10, ` : ''}{ours.computed.label || 'no score yet'}) →
                        </Link>
                      )}
                      {a.asin && <CheckPriceButton amazon={{ asin: a.asin }} slug={a.slug || a.name} placement="alternative" small />}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
          {bestGuideFor(v) && (
            <section className={styles.card} aria-labelledby="best">
              <h2 id="best" className={styles.sideHeading}>How it ranks</h2>
              <p className={styles.rankLine}>
                #{bestGuideFor(v).verdicts.findIndex((x) => x.slug === v.slug) + 1} of {bestGuideFor(v).verdicts.length} in{' '}
                <Link to={`/best/${bestGuideFor(v).slug}`}>the best {bestGuideFor(v).name.toLowerCase()}</Link>
              </p>
            </section>
          )}
          {comparisonsFor(v.slug).length > 0 && (
            <section className={styles.card} aria-labelledby="compared">
              <h2 id="compared" className={styles.sideHeading}>Compared with</h2>
              <ul className={styles.comparedList}>
                {comparisonsFor(v.slug).map((c) => (
                  <li key={c.slug}><Link to={`/compare/${c.slug}`}>{v.productName} vs {otherSide(c, v.slug).productName}</Link></li>
                ))}
              </ul>
            </section>
          )}
          <div className={styles.card}>
            <p className={styles.sideCtaTitle}>{v.productName}</p>
            <CheckPriceButton amazon={v.amazon} slug={v.slug} placement="sidebar" small />
          </div>
        </aside>
      </div>

      {/* Related reading: comparisons, the Best guide, similar verdicts */}
      <RelatedReading v={v} />

      {/* 7. Sources */}
      <section className={styles.section} aria-labelledby="sources">
        <h2 id="sources">Sources</h2>
        <ol className={styles.sources}>
          {v.sources.map((s) => (
            <li key={s.id} id={`source-${s.id}`}>
              <a href={s.url} {...(s.url.startsWith('#') ? {} : { target: '_blank', rel: 'noopener' })}>
                {s.outlet}: {s.title}
              </a>
              <span className="muted">
                {' '}
                ({s.type === 'expert' ? 'expert review' : s.type === 'owner' ? 'owner' : 'specs'}
                {s.author ? `, ${s.author}` : ''}
                {s.published ? `, published ${formatDate(s.published)}` : ''}; checked {formatDate(s.checked)})
              </span>
              {s.quote && <q className={styles.quote}>{s.quote}</q>}
            </li>
          ))}
        </ol>
        <p className="muted">
          Last updated {formatDate(v.updated)}. <Link to="/how-we-make-verdicts">How we make verdicts</Link>
        </p>
      </section>

      {/* 8. Transparency and disclosure */}
      <footer className={styles.pageFooter}>
        <TransparencyNote />
        <AffiliateDisclosure />
      </footer>
      <StickyPriceBar v={v} watchId="price-top" />
    </article>
  );
}
