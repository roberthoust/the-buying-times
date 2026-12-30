import { Link, Navigate, useParams } from 'react-router-dom';
import Seo from '../components/Seo';
import ScoreBadge, { VerdictLabel } from '../components/ScoreBadge';
import CheckPriceButton from '../components/CheckPriceButton';
import { AffiliateDisclosure } from '../components/Notices';
import { getBestGuide, shortBestFor } from '../lib/best';
import { formatDate, getAllVerdicts } from '../lib/verdicts';
import { finderTypes } from '../lib/finder';
import finderMapping from '../data/finder.json';
import { getUseFit, getUseFits } from '../lib/useFit';
import { sidesOf } from '../lib/comparisons';
import { absoluteUrl, bestTitle, metaDescription, SITE_NAME } from '../lib/site';
import PageNotFound from './PageNotFound';
import { TypeUseLinks } from '../components/UseLinks';
import UseSections from '../components/UseSections';
import { RankingNote, UseSources } from '../components/UseRanking';
import BestUse from './BestUse';
import { getBestUsePage, getUseSection, sectionsFor } from '../lib/bestUsePages';
import { numberUseSources } from '../lib/bestUse';
import { photo } from '../lib/photo';
import styles from './Best.module.css';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// /best/<subcategory>: every verdict of one product type, ranked by score,
// then ranked by use if the type has no separate use pages (lib/bestUse.js).
export default function Best() {
  const { slug } = useParams();
  const g = getBestGuide(slug);
  if (!g) {
    const page = getBestUsePage(slug);
    if (page) return <BestUse page={page} />;
    const section = getUseSection(slug);
    return section ? <Navigate to={section.path} replace /> : <PageNotFound />;
  }

  const path = `/best/${g.slug}`;
  const lower = g.name.toLowerCase();
  const top = g.verdicts[0];
  const uses = sectionsFor(g.slug);
  const { sources, number } = numberUseSources(uses);
  const ranking = uses.length ? getUseFit(g.slug) : null;
  const updated = [g.updated, ranking?.updated || ranking?.generated || ''].sort().pop();
  const description = metaDescription(`The ${plural(g.verdicts.length, `${lower.replace(/s$/, '')} we've rated`, `${lower} we've rated`)}, ranked by verdict score, with who each one is best for. Built from expert reviews and owner opinions.`);

  return (
    <div className="page">
      <Seo
        fullTitle={bestTitle({ name: g.name, year: (updated || '').slice(0, 4), count: g.verdicts.length })}
        description={description}
        path={path}
        type="article"
        image={top.image || undefined}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: `Best ${lower}`,
          description,
          url: absoluteUrl(path),
          numberOfItems: g.verdicts.length,
          itemListElement: g.verdicts.map((v, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name: v.productName,
            url: absoluteUrl(`/reviews/${v.slug}`),
          })),
          publisher: { '@type': 'Organization', name: SITE_NAME, url: absoluteUrl('/') },
        }}
      />

      <header className={styles.head}>
        <p className="eyebrow"><Link to="/guides">Buying guides</Link></p>
        <h1>The best {lower}</h1>
        <p className={styles.dek}>
          Every {lower.replace(/s$/, '')} we&apos;ve rated, ranked by verdict score. They don&apos;t all do the same job, so
          check who each one is best for before you pick the top of the list.
        </p>
        <p className={styles.scope}>Ranked by our overall score among the {plural(g.verdicts.length, `${lower.replace(/s$/, '')} we've reviewed`, `${lower} we've reviewed`)}. Products we haven&apos;t reviewed aren&apos;t included.</p>
        <p className={styles.meta}>Updated {formatDate(updated)}. Scores come from expert reviews and owner opinions. <Link to="/how-we-make-verdicts">How we score</Link></p>
        <p className={styles.meta}>
          Not sure which fits you?{' '}
          <Link to={finderTypes(finderMapping, getUseFits(), getAllVerdicts()).some((t) => t.slug === g.slug) ? `/finder?type=${g.slug}` : '/finder'}>Answer three questions in the product finder</Link>.
        </p>
        <TypeUseLinks type={g.slug} />
      </header>

      <section aria-labelledby="quick" className={styles.quick}>
        <h2 id="quick" className={styles.quickTitle}>Quick picks</h2>
        <ol className={styles.quickList}>
          {g.verdicts.map((v) => (
            <li key={v.slug}>
              <a href={`#${v.slug}`} className={styles.quickName}>{v.productName}</a>
              <span className={styles.quickScore}><ScoreBadge score={v.computed.score} label={v.computed.label} size="sm" /></span>
              <span className={styles.quickFor}>Best for: {shortBestFor(v)}</span>
            </li>
          ))}
        </ol>
      </section>

      <AffiliateDisclosure />

      <ol className={styles.list}>
        {g.verdicts.map((v, i) => (
          <li key={v.slug} id={v.slug} className={styles.item}>
            <div className={styles.media}>
              <span className={styles.rank} aria-hidden="true">{i + 1}</span>
              {v.image && <img alt={v.imageAlt || v.productName} loading={i ? 'lazy' : 'eager'} width="400" height="300" {...photo(v.image, '240px')} />}
            </div>
            <div className={styles.body}>
              <h2 className={styles.name}><Link to={`/reviews/${v.slug}`}>{v.productName}</Link></h2>
              <p className={styles.score}>
                <ScoreBadge score={v.computed.score} label={v.computed.label} size="sm" />
                <VerdictLabel label={v.computed.label} />
                <span className={styles.evidence}>
                  {plural(v.computed.expertCount, 'expert review', 'expert reviews')}, {plural(v.computed.ownerCount, 'owner opinion', 'owner opinions')}
                </span>
              </p>
              <p>{v.verdict.summary}</p>
              <div className={styles.fit}>
                <div>
                  <h3>Best for</h3>
                  <ul>{v.verdict.bestFor.map((b) => <li key={b.text}>{b.text}</li>)}</ul>
                </div>
                <div>
                  <h3>Skip it if</h3>
                  <ul>{v.verdict.skipIf.slice(0, 2).map((b) => <li key={b.text}>{b.text}</li>)}</ul>
                </div>
              </div>
              <div className={styles.actions}>
                <CheckPriceButton amazon={v.amazon} slug={v.slug} placement="best" small />
                <Link to={`/reviews/${v.slug}`} className={styles.read}>Full verdict and sources</Link>
              </div>
            </div>
          </li>
        ))}
      </ol>

      {uses.length > 0 && <UseSections name={lower} uses={uses} number={number} />}

      {g.comparisons.length > 0 && (
        <section aria-labelledby="h2h" className={styles.h2h}>
          <h2 id="h2h">Head to head</h2>
          <ul>
            {g.comparisons.map((c) => (
              <li key={c.slug}><Link to={`/compare/${c.slug}`}>{sidesOf(c)[c.a].productName} vs {sidesOf(c)[c.b].productName}</Link></li>
            ))}
          </ul>
        </section>
      )}

      <p className={styles.note}>
        Every claim on this page comes from the full verdicts, where each one is linked to its expert review or owner
        video. We add products as we finish researching them.
      </p>

      {uses.length > 0 && (
        <>
          <RankingNote products={lower} many />
          <UseSources sources={sources} />
        </>
      )}
    </div>
  );
}
