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

  return (
    <div className={styles.container}>
      {/* ✅ SEO META TAGS */}
      <Helmet>
        <title>Explore Product Reviews | The Buying Times</title>
        <meta
          name="description"
          content="Honest, in-depth reviews of top-rated tech, kitchen, home, and lifestyle products. Compare and discover the best gear to buy with confidence."
        />
        <link rel="canonical" href="https://www.thebuyingtimes.com/products" />
      </Helmet>

      <h1 className={styles.pageTitle}>Explore Product Reviews</h1>
      <p className={styles.description}>
        In-depth, honest reviews to help you make confident buying decisions.
      </p>

      {/* Main Category Buttons */}
      <nav className={styles.categoryButtons}>
        {Object.keys(grouped).map((cat) => (
          <Link
            key={cat}
            to={`/products/${cat}`}
            className={styles.categoryBtn}
          >
            {formatText(cat)}
          </Link>
        ))}
      </nav>

      {/* Category + Subcategory Sections */}
      {Object.entries(grouped).map(([category, subs]) => (
        <div key={category} className={styles.categoryBlock}>
          <h2 className={styles.sectionTitle}>{formatText(category)}</h2>

          {/* Subcategory Buttons */}
          <div className={styles.subcategoryButtons}>
            {Object.keys(subs).map((sub) => (
              <Link
                key={sub}
                to={`/products/${category}/${sub}`}
                className={styles.subcategoryBtn}
              >
                {formatText(sub)}
              </Link>
            ))}
          </div>

          {/* Subcategory Review Lists */}
          {Object.entries(subs).map(([sub, items]) => (
            <div key={sub} className={styles.subcategoryBlock}>
              <h3 className={styles.subcategoryTitle}>{formatText(sub)}</h3>
              <div className={styles.grid}>
                {items.map((review) => (
                  <div key={review.id} className={styles.card}>
                    <img src={review.image} alt={review.title} />
                    <h3>{review.title}</h3>
                    <p className={styles.rating}>Rating: {review.rating} / 5</p>
                    <Link to={`/reviews/${review.id}`} className={styles.button}>
                      Read Full Review
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ))}

      <div style={{ textAlign: 'center', marginTop: '4rem' }}>
        <Link to="/" className={styles.button}>← Back to Home</Link>
      </div>
    </div>
  );
}

export default Products;