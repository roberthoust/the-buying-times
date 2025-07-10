import { Link } from 'react-router-dom';
import styles from './FeaturedReviewsRow.module.css';
import reviewData from '../data/reviews.json';
import ReviewCard from './ReviewCard';

function FeaturedReviewsRow() {
  const featuredOrder = [
    'yamaha-hs8',
    'apple-macbook-air-m4-2025',
    'durgod-k310-corona'
  ];

  const featured = featuredOrder
    .map(id => reviewData.find(r => r.id === id))
    .filter(Boolean);

  return (
    <section className={styles.featuredSection}>
      <div className={styles.headerBlock}>
        <h2 className={styles.title}>Featured Reviews</h2>
        <p className={styles.subtitle}>
          Our most recommended products, reviewed and rated.
        </p>
      </div>
    <p className={styles.scrollHint}>Swipe to explore more reviews →</p>
      <div className={styles.scrollContainer}>
        <div className={styles.scrollRow}>
          {featured.map((review) => (
            <div key={review.id} className={styles.cardWrapper}>
              <ReviewCard review={review} />
            </div>
          ))}
        </div>
      </div>

      <div className={styles.ctaLink}>
        <Link to="/products" className={styles.browseBtn}>
          Browse All Reviews
        </Link>
      </div>
    </section>
  );
}

export default FeaturedReviewsRow;