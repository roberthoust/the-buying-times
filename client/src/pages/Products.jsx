import { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import reviewData from '../data/reviews.json';
import styles from './Products.module.css';

function Products() {
  // Group all reviews by category + subcategory
  const grouped = {};
  for (const review of reviewData) {
    const main = review.category;
    const sub = review.subcategory || 'other';

    if (!grouped[main]) grouped[main] = {};
    if (!grouped[main][sub]) grouped[main][sub] = [];

    grouped[main][sub].push(review);
  }

  const formatText = (str) =>
    str.replace(/-/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());

  const categoryKeys = Object.keys(grouped);
  const initialCategory = categoryKeys[0];
  const initialSubcategory = Object.keys(grouped[initialCategory])[0];

  const [activeCategory, setActiveCategory] = useState(initialCategory);
  const [activeSubcategory, setActiveSubcategory] = useState(initialSubcategory);

  const handleCategoryClick = (cat) => {
    setActiveCategory(cat);
    const firstSub = Object.keys(grouped[cat])[0];
    setActiveSubcategory(firstSub);
  };

  const subcategoryKeys = grouped[activeCategory]
    ? Object.keys(grouped[activeCategory])
    : [];

  const productListSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "name": "Product Reviews – The Buying Times",
    "description": "Explore honest product reviews for tech, kitchen, home, and lifestyle gear to help you buy smarter.",
    "url": "https://www.thebuyingtimes.com/products",
    "mainEntity": reviewData.map((item, i) => ({
      "@type": "Product",
      "name": item.title,
      "image": `https://www.thebuyingtimes.com${item.image}`,
      "url": `https://www.thebuyingtimes.com/reviews/${item.id}`,
      "description": item.description || `Review of ${item.title}`,
      "brand": {
        "@type": "Brand",
        "name": item.brand || "Unknown"
      },
      "aggregateRating": {
        "@type": "AggregateRating",
        "ratingValue": item.rating,
        "reviewCount": 1
      },
      "position": i + 1
    }))
  };

  return (
    <div className={styles.container}>
      <Helmet>
        {/* Helmet meta and schema */}
        <title>Explore Product Reviews | The Buying Times</title>
        <meta name="description" content="Honest, in-depth reviews of top-rated tech, kitchen, home, and lifestyle products. Compare and discover the best gear to buy with confidence." />
        <link rel="canonical" href="https://www.thebuyingtimes.com/products" />
        <meta property="og:title" content="Explore Product Reviews | The Buying Times" />
        <meta property="og:description" content="Browse honest reviews across categories like tech, kitchen, and lifestyle gear." />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://www.thebuyingtimes.com/products" />
        <meta property="og:image" content="https://www.thebuyingtimes.com/images/preview.jpg" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Explore Product Reviews | The Buying Times" />
        <meta name="twitter:description" content="Browse honest product reviews across tech, kitchen, and lifestyle categories." />
        <meta name="twitter:image" content="https://www.thebuyingtimes.com/images/preview.jpg" />
        <script type="application/ld+json">
          {JSON.stringify(productListSchema)}
        </script>
      </Helmet>

      <h1 className={styles.pageTitle}>Explore Product Reviews</h1>
      <p className={styles.description}>
        In-depth, honest reviews to help you make confident buying decisions.
      </p>

      {/* Category Tabs */}
      <div className={styles.categoryTabs}>
        {categoryKeys.map((cat) => (
          <button
            key={cat}
            className={`${styles.tabBtn} ${activeCategory === cat ? styles.active : ''}`}
            onClick={() => handleCategoryClick(cat)}
          >
            {formatText(cat)}
          </button>
        ))}
      </div>

      {/* Subcategory + Grid in a stable wrapper */}
      <div className={styles.contentBlock}>
        {subcategoryKeys.length > 0 && (
          <div className={styles.subcategoryButtons}>
            {subcategoryKeys.map((sub) => (
              <button
                key={sub}
                className={`${styles.subcategoryBtn} ${activeSubcategory === sub ? styles.active : ''}`}
                onClick={() => setActiveSubcategory(sub)}
              >
                {formatText(sub)}
              </button>
            ))}
          </div>
        )}

        {grouped[activeCategory] && grouped[activeCategory][activeSubcategory] ? (
          <div className={styles.grid}>
            {grouped[activeCategory][activeSubcategory].map((review) => (
              <div key={review.id} className={styles.card}>
                <img src={review.image} alt={review.title} loading="lazy" />
                <h3>{review.title}</h3>
                <div className={styles.ratingBadge}>
                  {review.rating} / 5
                </div>
                <Link to={`/reviews/${review.id}`} className={styles.button}>
                  Read Full Review
                </Link>
              </div>
            ))}
          </div>
        ) : (
          <p style={{ textAlign: 'center' }}>No products found in this subcategory.</p>
        )}
      </div>

      <div style={{ textAlign: 'center', marginTop: '4rem' }}>
        <Link to="/" className={styles.button}>← Back to Home</Link>
      </div>
    </div>
  );
}

export default Products;