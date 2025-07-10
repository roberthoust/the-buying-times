// Home.jsx (or your main landing page file)
import { Helmet } from 'react-helmet-async';
import styles from './Home.module.css';
import Hero from '../components/Hero';
import FeaturedReviewsSlideshow from '../components/FeaturedReviewsSlideshow';
import FeaturedReviewsRow from '../components/FeaturedReviewsRow';
import ExcerptsPanel from '../components/ExcerptsPanel';
import NewsletterSignup from '../components/NewsletterSignup';

function Home() {
  return (
    <div className={styles.wrapper}>
      <Helmet>
        <title>Buying Times – Honest Product Reviews & Guides</title>
        <meta
          name="description"
          content="Explore honest product reviews in tech, kitchen, and home. Discover guides and insights to help you buy smarter."
        />
        <link rel="canonical" href="https://www.thebuyingtimes.com/" />

        {/* Open Graph */}
        <meta property="og:title" content="Buying Times – Honest Product Reviews & Guides" />
        <meta property="og:description" content="Explore reviews and buying guides for tech, kitchen, and lifestyle gear." />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://www.thebuyingtimes.com/" />
        <meta property="og:image" content="https://www.thebuyingtimes.com/images/preview.jpg" />

        {/* Twitter Card */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Buying Times – Honest Product Reviews & Guides" />
        <meta name="twitter:description" content="Explore honest tech, home, and kitchen reviews to make smarter buying decisions." />
        <meta name="twitter:image" content="https://www.thebuyingtimes.com/images/preview.jpg" />

        {/* JSON-LD Structured Data */}
        <script type="application/ld+json">
          {`
          {
            "@context": "https://schema.org",
            "@type": "WebSite",
            "name": "Buying Times",
            "url": "https://www.thebuyingtimes.com",
            "description": "Buying Times is a personal product review site featuring honest reviews and curated buying guides for tech, kitchen, and lifestyle gear.",
            "publisher": {
              "@type": "Organization",
              "name": "Buying Times",
              "url": "https://www.thebuyingtimes.com",
              "logo": {
                "@type": "ImageObject",
                "url": "https://www.thebuyingtimes.com/images/logo.png"
              }
            },
            "potentialAction": {
              "@type": "SearchAction",
              "target": "https://www.thebuyingtimes.com/search?q={search_term_string}",
              "query-input": "required name=search_term_string"
            }
          }
          `}
        </script>
      </Helmet>

      <Hero />
      
      <hr className={styles.divider} />
      
      <div className={styles.tripleColumnRow}>
        <ExcerptsPanel type="guides" />
        <ExcerptsPanel type="blogs" />
        <NewsletterSignup />
      </div>
      
      <hr className={styles.divider} />


      <FeaturedReviewsRow />
    </div>
  );
}

export default Home;