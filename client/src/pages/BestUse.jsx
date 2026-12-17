import { Link } from 'react-router-dom';
import Seo from '../components/Seo';
import ScoreBadge, { VerdictLabel } from '../components/ScoreBadge';
import CheckPriceButton from '../components/CheckPriceButton';
import { AffiliateDisclosure } from '../components/Notices';
import { pageUpdated } from '../lib/bestUse';
import { getBestGuide } from '../lib/best';
import { getProblems } from '../lib/problems';
import { formatDate } from '../lib/verdicts';
import { MAX_TITLE_LENGTH, SITE_NAME, absoluteUrl, breadcrumbLd, categoryOf, subcategoryName } from '../lib/site';
import styles from './BestUse.module.css';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// /best/<type>-for-<use>: the verdicts whose "Best for" line names this use,
// ranked by verdict score. Every sentence about a product is its verdict's own.
export default function BestUse({ page }) {
  const typeName = subcategoryName(categoryOf(page.type), page.type) || page.type;
  const lower = typeName.toLowerCase();
  const year = (pageUpdated(page) || '').slice(0, 4);
  const path = `/best/${page.slug}`;
  const heading = `Best ${lower} for ${page.for}`;
  const long = `${heading}${year ? ` (${year})` : ''}: ${page.picks.length} picks from expert and owner reviews`;
  const options = [long, `${heading}${year ? ` (${year})` : ''}: ${page.picks.length} picks`, heading];
  const title = options.find((t) => t.length <= MAX_TITLE_LENGTH) || heading;
  const guide = getBestGuide(page.type);
  const description = `The ${page.picks.length} ${lower} we've rated that suit ${page.for}, ranked by verdict score, each with the line from its verdict that says why.`;

  // One numbered source list for the page; refs are per product.
  const sources = [];
  const number = {};
  for (const { v, bestFor } of page.picks) {
    for (const id of bestFor.sources) {
      const key = `${v.slug}-${id}`;
      const source = v.sources.find((s) => s.id === id);
      if (source && !number[key]) {
        sources.push({ key, source, product: v.productName });
        number[key] = sources.length;
      }
    }
  }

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
          These are the {lower} we&apos;ve rated whose verdict lists {page.for} under &ldquo;Best for&rdquo;, ranked by
          our score, which combines expert reviews, owner opinions and reliability. Each pick shows the line from its
          verdict that puts it here. <Link to="/how-we-make-verdicts">How we make verdicts</Link>
        </p>
        <p className={styles.meta}>Updated {formatDate(pageUpdated(page))}.</p>
      </header>

      <AffiliateDisclosure />

      <ol className={styles.list}>
        {page.picks.map(({ v, bestFor }, i) => (
          <li key={v.slug} className={styles.item}>
            <div className={styles.media}>
              <span className={styles.rank} aria-hidden="true">{i + 1}</span>
              {v.image && <img src={v.image} alt={v.imageAlt || v.productName} loading={i ? 'lazy' : 'eager'} width="320" height="240" />}
            </div>
            <div className={styles.body}>
              <h2 className={styles.name}><Link to={`/reviews/${v.slug}`}>{v.productName}</Link></h2>
              <p className={styles.score}>
                <ScoreBadge score={v.computed.score} label={v.computed.label} size="sm" />
                <VerdictLabel label={v.computed.label} />
                <span className="muted">{plural(v.computed.expertCount, 'expert review', 'expert reviews')}, {plural(v.computed.ownerCount, 'owner opinion', 'owner opinions')}</span>
              </p>
              <p className={styles.bestFor}>
                <strong>Best for:</strong> {bestFor.text}
                <sup className="refs">
                  {bestFor.sources.filter((id) => number[`${v.slug}-${id}`]).map((id) => (
                    <a key={id} href={`#source-${v.slug}-${id}`} aria-label={`Source ${number[`${v.slug}-${id}`]}`}>[{number[`${v.slug}-${id}`]}]</a>
                  ))}
                </sup>
              </p>
              <div className={styles.actions}>
                <CheckPriceButton amazon={v.amazon} slug={v.slug} placement="best_use" small />
                <Link to={`/reviews/${v.slug}`}>Full verdict</Link>
                {getProblems(v.slug) && <Link to={`/problems/${v.slug}`}>Common problems</Link>}
              </div>
            </div>
          </li>
        ))}
      </ol>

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
        {guide && <p className="muted">See every {lower.replace(/s$/, '')} we&apos;ve rated in <Link to={`/best/${guide.slug}`}>the best {lower}</Link>, or answer three questions in the <Link to={`/finder?type=${page.type}`}>product finder</Link>.</p>}
      </section>
    </div>
  );
}
