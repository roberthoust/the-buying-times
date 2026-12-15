import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import styles from './BlogPost.module.css';

function WhatMakesAGoodAirFryer() {
  const blogUrl = 'https://thebuyingtimes.vercel.app/blog/what-makes-a-good-air-fryer';
  const blogTitle = 'What Makes a Good Air Fryer?';
  const description = 'Explore key features to look for in an air fryer—from size to performance. See why the Ninja AF101 is our top choice for 2025.';
  const image = 'https://thebuyingtimes.vercel.app/images/ninja-af101-air-fryer.jpg'; // replace with actual image if available

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "headline": blogTitle,
    "description": description,
    "url": blogUrl,
    "datePublished": "2025-07-01",
    "author": {
      "@type": "Organization",
      "name": "Buying Times"
    },
    "image": image
  };

  return (
    <div className={styles.postContainer}>
      <Helmet>
        <title>{blogTitle} | The Buying Times</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={blogUrl} />

        {/* Open Graph */}
        <meta property="og:title" content={`${blogTitle} | The Buying Times`} />
        <meta property="og:description" content={description} />
        <meta property="og:type" content="article" />
        <meta property="og:url" content={blogUrl} />
        <meta property="og:image" content={image} />

        {/* Twitter Card */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={`${blogTitle} | The Buying Times`} />
        <meta name="twitter:description" content={description} />
        <meta name="twitter:image" content={image} />

        {/* JSON-LD Structured Data */}
        <script type="application/ld+json">
          {JSON.stringify(structuredData)}
        </script>
      </Helmet>

      <h1 className={styles.title}>{blogTitle}</h1>
      <p className={styles.meta}>Published July 2025 • 4 min read</p>

      <p>
        Air fryers have exploded in popularity—and for good reason. The right model can bring
        crispy, golden meals to your table with little oil and minimal mess. After reviewing
        several top contenders, I found the <Link to="/reviews/ninja-af101-air-fryer">Ninja AF101 Air Fryer</Link> to be the most
        balanced for performance, ease of use, and value—especially for smaller households.
      </p>

      <h2>Key Features to Consider</h2>
      <ul>
        <li><strong>Capacity:</strong> Enough to feed your household or guests.</li>
        <li><strong>Ease of Cleaning:</strong> Look for nonstick baskets and dishwasher-safe components.</li>
        <li><strong>Controls:</strong> Digital interfaces with presets are easier to use than analog dials.</li>
        <li><strong>Performance:</strong> Even heating and crisping power are essential for best results.</li>
        <li><strong>Build Quality:</strong> A solid housing and easy-to-read display increase longevity and ease of use.</li>
      </ul>

      <p>
        Brands like <strong>Ninja</strong> and <strong>Instant Pot</strong> continue to dominate because they balance
        performance, usability, and price. If you're short on counter space, look for compact models
        or multi-use air fryer ovens.
      </p>

      <h2>Our Recommendation</h2>
      <p>
        The <Link to="/reviews/ninja-af101-air-fryer">Ninja AF101 Air Fryer</Link> delivers consistent results with a compact footprint
        and intuitive digital controls. Read our full review to learn why it's one of the best air fryers you can buy in 2025.
      </p>

      <div className={styles.backLink}>
        <Link to="/blog">&larr; Back to Blogs</Link>
      </div>
    </div>
  );
}

export default WhatMakesAGoodAirFryer;