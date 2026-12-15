// Home.jsx (or your main landing page file)
import { Helmet } from 'react-helmet-async';
import styles from './Home.module.css';
import { Link } from 'react-router-dom';
import NewsletterSignup from '../components/NewsletterSignup';

// "air-fryers" -> "air fryers" for section labels
const label = (s = '') => s.replace(/-/g, ' ');
import reviewData from '../data/reviews.json';

const byId = (id) => reviewData.find((r) => r.id === id);

// Front page picks
const lead = byId('apple-macbook-air-m4-2025');
const side = ['bose-quietcomfort-35-ii', 'audio-technica-ath-m50x', 'yamaha-hs8'].map(byId).filter(Boolean);
const latest = ['samsung-t5-2tb', 'ninja-af101-air-fryer', 'north-face-jester-backpack', 'durgod-k310-corona']
  .map(byId)
  .filter(Boolean);

const blogPosts = [
  { title: 'How to Choose the Best SSD', to: '/blog/how-to-choose-best-ssd' },
  { title: 'What Makes a Good Air Fryer?', to: '/blog/what-makes-a-good-air-fryer' },
  { title: 'How to Choose a Blender', to: '/blog/how-to-choose-a-blender' },
];

// The first section title of a review reads like a newspaper headline
const headline = (r) => r.content?.[0]?.title ?? r.title;

// First sentence of the review's final section works as a summary
const dek = (r) => {
  const text = r.content?.[r.content.length - 1]?.text ?? '';
  const first = text.split(/(?<=\.)\s/)[0];
  return first;
};

function Home() {
  return (
    <div className={styles.wrapper}>
      <Helmet>
        <title>Buying Times – Honest Product Reviews & Guides</title>
        <meta
          name="description"
          content="Explore honest product reviews in tech, kitchen, and home. Discover guides and insights to help you buy smarter."
        />
        <link rel="canonical" href="https://thebuyingtimes.vercel.app/" />

        {/* Open Graph */}
        <meta property="og:title" content="Buying Times – Honest Product Reviews & Guides" />
        <meta property="og:description" content="Explore reviews and buying guides for tech, kitchen, and lifestyle gear." />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://thebuyingtimes.vercel.app/" />
        <meta property="og:image" content="https://thebuyingtimes.vercel.app/images/logo_og_size.png" />

        {/* Twitter Card */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Buying Times – Honest Product Reviews & Guides" />
        <meta name="twitter:description" content="Explore honest tech, home, and kitchen reviews to make smarter buying decisions." />
        <meta name="twitter:image" content="https://thebuyingtimes.vercel.app/images/logo_og_size.png" />

        {/* JSON-LD Structured Data */}
        <script type="application/ld+json">
          {`
          {
            "@context": "https://schema.org",
            "@type": "WebSite",
            "name": "Buying Times",
            "url": "https://thebuyingtimes.vercel.app",
            "description": "Buying Times is a personal product review site featuring honest reviews and curated buying guides for tech, kitchen, and lifestyle gear.",
            "publisher": {
              "@type": "Organization",
              "name": "Buying Times",
              "url": "https://thebuyingtimes.vercel.app",
              "logo": {
                "@type": "ImageObject",
                "url": "https://thebuyingtimes.vercel.app/images/logo.png"
              }
            },
            "potentialAction": {
              "@type": "SearchAction",
              "target": "https://thebuyingtimes.vercel.app/search?q={search_term_string}",
              "query-input": "required name=search_term_string"
            }
          }
          `}
        </script>
      </Helmet>

      <section className={styles.front}>
        {lead && (
          <article className={styles.lead}>
            <span className="kicker">Review · {label(lead.subcategory)}</span>
            <h1 className={styles.leadHed}>
              <Link to={`/reviews/${lead.id}`}>{headline(lead)}</Link>
            </h1>
            <p className={styles.leadDek}>{dek(lead)}</p>
            <ul className={styles.leadPoints}>
              {lead.pros?.slice(0, 2).map((p) => <li key={p}>{p}</li>)}
            </ul>
            <p className={styles.meta}>
              <strong>Rating {lead.rating} / 5</strong> · <Link to={`/reviews/${lead.id}`}>Read the full review</Link>
            </p>
          </article>
        )}

        {lead && (
          <figure className={styles.leadArt}>
            <Link to={`/reviews/${lead.id}`}>
              <img src={lead.image} alt={lead.title} />
            </Link>
            <figcaption className={styles.meta}>{lead.title}</figcaption>
          </figure>
        )}

        <aside className={styles.side}>
          {side.map((r) => (
            <article key={r.id} className={styles.sideItem}>
              <span className="kicker">{label(r.subcategory)}</span>
              <h2 className={styles.sideHed}>
                <Link to={`/reviews/${r.id}`}>{headline(r)}</Link>
              </h2>
              <p className={styles.meta}>
                {r.title} · <strong>{r.rating} / 5</strong>
              </p>
            </article>
          ))}
        </aside>
      </section>

      <section className={styles.band}>
        <div className={styles.guide}>
          <h2 className="section-label">The Guide</h2>
          <div className={styles.guideBody}>
            <Link to="/guides/ultimate-home-office-2025" className={styles.guideArt}>
              <img
                src="/images/guides/ultimate-home-office-2025/shw-standing-desk.jpg"
                alt="Standing desk for a home office"
              />
            </Link>
            <div className={styles.guideText}>
              <span className="kicker">Buying Guide</span>
              <h3 className={styles.guideHed}>
                <Link to="/guides/ultimate-home-office-2025">The Ultimate Home Office Guide: 2025</Link>
              </h3>
              <p className={styles.dek}>
                Building the perfect home office isn’t about buying everything. It’s about buying smart. We lay out the essentials.
              </p>
              <Link to="/guides" className={styles.more}>All guides →</Link>
            </div>
          </div>
        </div>

        <div className={styles.blog}>
          <h2 className="section-label">From the Blog</h2>
          <ul className={styles.blogList}>
            {blogPosts.map((b) => (
              <li key={b.to}>
                <Link to={b.to}>{b.title}</Link>
              </li>
            ))}
          </ul>
          <NewsletterSignup />
        </div>
      </section>

      <section className={styles.latest}>
        <h2 className="section-label">Latest Reviews</h2>
        <div className={styles.grid}>
          {latest.map((r) => (
            <Link key={r.id} to={`/reviews/${r.id}`} className={styles.card}>
              <img src={r.image} alt={r.title} loading="lazy" />
              <span className="kicker">{label(r.subcategory)}</span>
              <span className={styles.cardHed}>{headline(r)}</span>
              <span className={styles.meta}>
                {r.title} · <strong>{r.rating} / 5</strong>
              </span>
            </Link>
          ))}
        </div>
        <Link to="/reviews" className={styles.allLink}>Browse all reviews →</Link>
      </section>
    </div>
  );
}

export default Home;