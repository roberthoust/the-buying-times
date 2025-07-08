import { useState, useEffect, useRef } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import styles from './Home.module.css';
import reviewData from '../data/reviews.json';
import ReviewCard from '../components/ReviewCard';

function Home() {
  const featuredOrder = [
    'apple-macbook-air-m4-2025',
    'yamaha-hs8',
    'durgod-k310-corona',
    'tcl-55r646',
  ];

  const featured = featuredOrder
    .map(id => reviewData.find(r => r.id === id))
    .filter(Boolean);

  const [index, setIndex] = useState(0);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);
  const intervalRef = useRef(null);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    startAutoSlide();
    return () => clearInterval(intervalRef.current);
  }, [featured.length]);

  const startAutoSlide = () => {
    clearInterval(intervalRef.current);
    intervalRef.current = setInterval(() => {
      setIndex(prev => (prev === featured.length - 1 ? 0 : prev + 1));
    }, 5500);
  };

  const prev = () => {
    setIndex(prev => (prev === 0 ? featured.length - 1 : prev - 1));
    startAutoSlide();
  };

  const next = () => {
    setIndex(prev => (prev === featured.length - 1 ? 0 : prev + 1));
    startAutoSlide();
  };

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

        <script type="application/ld+json">
          {`
          {
            "@context": "https://schema.org",
            "@type": "Organization",
            "name": "Buying Times",
            "url": "https://www.thebuyingtimes.com",
            "logo": "https://www.thebuyingtimes.com/images/logo.png"
          }
          `}
        </script>
      </Helmet>

      <header className={styles.header}>
        <h1>Buying Times</h1>
        <p>Your trusted source for personal product opinions and reviews</p>
      </header>

      <main className={styles.main}>
        <section className={styles.featured}>
          <h2 className={styles.featuredTitle}>Featured Reviews</h2>
          <p className={styles.featuredSubtitle}>
            Carefully selected picks across tech, kitchen, and home gear.
          </p>

          <div className={styles.sliderWrapper}>
            {!isMobile && (
              <button className={`${styles.arrow} ${styles.left}`} onClick={prev}>
                <span>&#10094;</span>
              </button>
            )}

            <div className={styles.sliderContainer}>
              <div
                className={styles.sliderTrack}
                style={{
                  transform: !isMobile ? `translateX(-${index * 100}%)` : undefined,
                }}
              >
                {featured.map((review, i) => (
                  <div
                    key={review.id}
                    className={`${styles.slide} ${isMobile && index === i ? styles.active : ''}`}
                  >
                    <ReviewCard review={review} />
                  </div>
                ))}
              </div>
            </div>

            {!isMobile && (
              <button className={`${styles.arrow} ${styles.right}`} onClick={next}>
                <span>&#10095;</span>
              </button>
            )}
          </div>

          <div className={styles.ctaLink}>
            <Link to="/products" className={styles.browseBtn}>
              Browse All Reviews
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}

export default Home;