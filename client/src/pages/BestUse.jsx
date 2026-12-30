import { Link } from 'react-router-dom';
import Seo from '../components/Seo';
import ScoreBadge, { VerdictLabel } from '../components/ScoreBadge';
import CheckPriceButton from '../components/CheckPriceButton';
import { AffiliateDisclosure } from '../components/Notices';
import { FitBadge, NotForList, RankingNote, UseReasons, UseSources } from '../components/UseRanking';
import { numberUseSources, pageUpdated } from '../lib/bestUse';
import { getBestGuide } from '../lib/best';
import { getProblems } from '../lib/problems';
import { getUseFit } from '../lib/useFit';
import { formatDate } from '../lib/verdicts';
import { MAX_TITLE_LENGTH, SITE_NAME, absoluteUrl, breadcrumbLd, categoryOf, metaDescription, subcategoryName } from '../lib/site';
import { photo } from '../lib/photo';
import styles from './BestUse.module.css';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// /best/<type>-for-<use>: the reviewed products ranked by how well they fit
// this use (the approved AI ranking in src/data/useFit/<type>.json), then by
// overall score. Every reason cites sources of that product's own verdict.
export default function BestUse({ page }) {
  const typeName = subcategoryName(categoryOf(page.type), page.type) || page.type;
  const lower = typeName.toLowerCase();
  const one = lower.replace(/s$/, '');
  const useFit = getUseFit(page.type);
  const updated = pageUpdated(page, useFit);
  const year = (updated || '').slice(0, 4);
  const path = `/best/${page.slug}`;
  const heading = `Best ${lower} for ${page.for}`;
  const long = `${heading}${year ? ` (${year})` : ''}: ${page.picks.length} picks from expert and owner reviews`;
  const options = [long, `${heading}${year ? ` (${year})` : ''}: ${page.picks.length} picks`, heading];
  const title = options.find((t) => t.length <= MAX_TITLE_LENGTH) || heading;
  const guide = getBestGuide(page.type);
  const description = metaDescription(`The ${lower} we've reviewed, ranked by how well they suit ${page.for}, with reasons and weak spots from expert and owner reviews.`);

  const { sources, number } = numberUseSources([page]);

  return (
    <div className="page">
      <Seo
        fullTitle={title}
        description={description}
        path={path}
        type="article"
        image={page.picks[0].v.image || undefined}
        jsonLd={[
          {
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: heading,
            description,
            itemListElement: page.picks.map(({ v }, i) => ({ '@type': 'ListItem', position: i + 1, name: v.productName, url: absoluteUrl(`/reviews/${v.slug}`) })),
            publisher: { '@type': 'Organization', name: SITE_NAME, url: absoluteUrl('/') },
          },
          breadcrumbLd([
            ['Home', '/'],
            ['Buying guides', '/guides'],
            ...(guide ? [[`Best ${lower}`, `/best/${guide.slug}`]] : []),
            [heading, path],
          ]),
        ]}
      />
      <header className={styles.head}>
        <p className="eyebrow">
          <Link to="/guides">Buying guides</Link>
          {guide && <> / <Link to={`/best/${guide.slug}`}>Best {lower}</Link></>}
        </p>
        <h1>{long}</h1>
        <p className={styles.dek}>
          Ranked by how well each one suits {page.for}, judged from what expert reviewers and owners report about it,
          not by its overall score. Each pick shows why it fits and its weak spot for this use, with sources. When two
          fit equally well, the higher overall score goes first. <Link to="/how-we-make-verdicts">How we make verdicts</Link>
        </p>
        <p className={styles.scope}>Picks from the {plural(page.reviewed, `${one} we've reviewed`, `${lower} we've reviewed`)}. Products we haven&apos;t reviewed aren&apos;t included.</p>
        <p className={styles.meta}>Updated {formatDate(updated)}.</p>
      </header>

      <AffiliateDisclosure />

      <ol className={styles.list}>
        {page.picks.map((pick, i) => {
          const { v, fit } = pick;
          return (
          <li key={v.slug} className={styles.item}>
            <div className={styles.media}>
              <span className={styles.rank} aria-hidden="true">{i + 1}</span>
              {v.image && <img alt={v.imageAlt || v.productName} loading={i ? 'lazy' : 'eager'} width="320" height="240" {...photo(v.image, '200px')} />}
            </div>
            <div className={styles.body}>
              <h2 className={styles.name}><Link to={`/reviews/${v.slug}`}>{v.productName}</Link></h2>
              <p className={styles.fit}><FitBadge fit={fit} /> for {page.for}</p>
              <UseReasons pick={pick} number={number} use={page.for} />
              <p className={styles.score}>
                <span className="muted">Overall:</span>
                <ScoreBadge score={v.computed.score} label={v.computed.label} size="sm" />
                <VerdictLabel label={v.computed.label} />
                <span className="muted">{plural(v.computed.expertCount, 'expert review', 'expert reviews')}, {plural(v.computed.ownerCount, 'owner opinion', 'owner opinions')}</span>
              </p>
              <div className={styles.actions}>
                <CheckPriceButton amazon={v.amazon} slug={v.slug} placement="best_use" small />
                <Link to={`/reviews/${v.slug}`}>Full verdict</Link>
                {getProblems(v.slug) && <Link to={`/problems/${v.slug}`}>Common problems</Link>}
              </div>
            </div>
          </li>
          );
        })}
      </ol>

      {page.notFor.length > 0 && (
        <section aria-labelledby="not-for" className={styles.notFor}>
          <h2 id="not-for">Not the best choice for {page.for}</h2>
          <NotForList items={page.notFor} number={number} />
        </section>
      )}

      <RankingNote products={lower} />

      <UseSources sources={sources}>
        {guide && <p className="muted">See every {one} we&apos;ve rated in <Link to={`/best/${guide.slug}`}>the best {lower}</Link>, or answer three questions in the <Link to={`/finder?type=${page.type}`}>product finder</Link>.</p>}
      </UseSources>
    </div>
  );
}
