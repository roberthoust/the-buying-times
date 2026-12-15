import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import styles from './Guides.module.css';

const guideModules = import.meta.glob('/src/data/guides/*.json', { eager: true, import: 'default' });
const guides = Object.values(guideModules).map((guide) => ({
  title: guide.title,
  description: guide.description,
  slug: guide.slug,
  url: `https://thebuyingtimes.vercel.app/guides/${guide.slug}`
}));

function Guides() {
  const guideSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "name": "Product Guides – The Buying Times",
    "description": "Curated buying guides to help you discover top-rated products for productivity, comfort, and daily life.",
    "url": "https://thebuyingtimes.vercel.app/guides",
    "itemListElement": guides.map((guide, index) => ({
      "@type": "ListItem",
      "position": index + 1,
      "name": guide.title,
      "url": guide.url
    }))
  };

  return (
    <div className={styles.container}>
      <Helmet>
        <title>Product Buying Guides | The Buying Times</title>
        <meta
          name="description"
          content="Curated guides to help you find the best tech, home, and lifestyle products. Get expert recommendations on home offices, productivity gear, and more."
        />
        <link rel="canonical" href="https://thebuyingtimes.vercel.app/guides" />

        {/* Open Graph */}
        <meta property="og:title" content="Product Buying Guides | The Buying Times" />
        <meta property="og:description" content="Curated guides for tech, home office, and lifestyle gear to help you buy smarter." />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://thebuyingtimes.vercel.app/guides" />
        <meta property="og:image" content="https://thebuyingtimes.vercel.app/images/logo_og_size.png" />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Product Buying Guides | The Buying Times" />
        <meta name="twitter:description" content="Curated guides for home office, productivity, and lifestyle gear." />
        <meta name="twitter:image" content="https://thebuyingtimes.vercel.app/images/logo_og_size.png" />

        {/* Structured Data */}
        <script type="application/ld+json">{JSON.stringify(guideSchema)}</script>
      </Helmet>

      <h1 className={styles.pageTitle}>Product Guides</h1>
      <p className={styles.intro}>
        Explore curated setups designed to maximize comfort, productivity, and style—tailored to your lifestyle and goals.
      </p>

      <div className={styles.guideList}>
        {guides.map((guide) => (
          <div key={guide.slug} className={styles.guideCard}>
            <h2 className={styles.guideTitle}>{guide.title}</h2>
            <p className={styles.guideDescription}>{guide.description}</p>
            <Link to={`/guides/${guide.slug}`} className={styles.readMore}>
              View Guide →
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}

export default Guides;