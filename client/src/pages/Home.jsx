import { Link } from 'react-router-dom';
import Seo from '../components/Seo';
import VerdictCard from '../components/VerdictCard';
import ComparisonCard from '../components/ComparisonCard';
import { AffiliateDisclosure } from '../components/Notices';
import { LogoMark } from '../components/Logo';
import { getAllVerdicts } from '../lib/verdicts';
import { getBestGuides } from '../lib/best';
import { getAllComparisons } from '../lib/comparisons';
import { CATEGORIES, ORGANIZATION_LD, SITE_DESCRIPTION, SITE_NAME, SITE_URL, TAGLINE } from '../lib/site';
import styles from './Home.module.css';

export default function Home() {
  const verdicts = getAllVerdicts();
  const comparisons = getAllComparisons();
  const counts = verdicts.reduce((acc, v) => ({ ...acc, [v.category]: (acc[v.category] || 0) + 1 }), {});

  return (
    <div>
      <Seo
        description={SITE_DESCRIPTION}
        path="/"
        jsonLd={[{ '@context': 'https://schema.org', '@type': 'WebSite', name: SITE_NAME, url: SITE_URL, description: SITE_DESCRIPTION }, ORGANIZATION_LD]}
      />

      <section className={styles.hero}>
        <div className="page">
          <p className="eyebrow">{TAGLINE}</p>
          <h1 className={styles.heroTitle}>What experts and owners really say, in one verdict.</h1>
          <p className={styles.heroText}>
            We gather the expert reviews and the owner reports, show you where they agree and disagree, and link every source.
            No fake testing, no invented reviewers.
          </p>
          <div className={styles.heroLinks}>
            <Link to="/reviews" className={styles.primary}>See the latest verdicts</Link>
            <Link to="/finder" className={styles.secondary}>Find the right product</Link>
            <Link to="/how-we-make-verdicts" className={styles.secondary}>How we make verdicts</Link>
          </div>
        </div>
      </section>

      <section className="page">
        <div className={styles.sectionHead}>
          <h2>Latest verdicts</h2>
          <Link to="/reviews">All verdicts</Link>
        </div>
        <AffiliateDisclosure />
        <div className={styles.grid}>
          {verdicts.slice(0, 6).map((v) => <VerdictCard key={v.slug} v={v} />)}
        </div>
      </section>

      {getBestGuides().length > 0 && (
        <section className="page">
          <div className={styles.sectionHead}>
            <h2>Best picks</h2>
            <Link to="/guides">All guides</Link>
          </div>
          <div className={styles.categories}>
            {getBestGuides().map((g) => (
              <Link key={g.slug} to={`/best/${g.slug}`} className={styles.category}>
                <strong>Best {g.name.toLowerCase()}</strong>
                <span>{g.verdicts.length} ranked</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {comparisons.length > 0 && (
        <section className="page">
          <div className={styles.sectionHead}>
            <h2>Head to head</h2>
            <Link to="/compare">All comparisons</Link>
          </div>
          <ul className={styles.comparisons}>
            {comparisons.slice(0, 4).map((c) => <li key={c.slug}><ComparisonCard c={c} /></li>)}
          </ul>
        </section>
      )}

      <section className="page">
        <div className={styles.sectionHead}>
          <h2>Browse by category</h2>
        </div>
        <div className={styles.categories}>
          {Object.entries(CATEGORIES).map(([key, cat]) => (
            <Link key={key} to={`/category/${key}`} className={styles.category}>
              <strong>{cat.name}</strong>
              <span>{counts[key] ? `${counts[key]} ${counts[key] === 1 ? 'verdict' : 'verdicts'}` : 'Coming soon'}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="page">
        <div className={styles.how}>
          <LogoMark size={40} />
          <div>
            <h2>How a verdict is made</h2>
            <ol className={styles.steps}>
              <li><strong>Gather</strong> expert reviews from trusted sites and owner opinions from sources that allow it.</li>
              <li><strong>Analyze</strong> every claim and flag where sources disagree.</li>
              <li><strong>Write</strong> the page with AI from those sources only, each claim linked.</li>
              <li><strong>Check</strong> each draft against its sources automatically. An editor approves it before it goes live.</li>
            </ol>
            <Link to="/how-we-make-verdicts">Read the full method and the score formula</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
