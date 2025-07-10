import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import styles from './FeaturedReviewsSlideshow.module.css';
import reviewData from '../data/reviews.json';
import ReviewCard from './ReviewCard';

function FeaturedReviewsSlideshow() {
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
  const intervalRef = useRef(null);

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

  return (
    <section className={styles.featuredSection}>
      <div className={styles.headerBlock}>
        <h2 className={styles.title}>Featured Reviews</h2>
        <p className={styles.subtitle}>Carefully selected picks across tech, kitchen, and home gear.</p>
      </div>

      <div className={styles.sliderWrapper}>
        <div className={styles.sliderContainer}>
          <div
            className={styles.sliderTrack}
            style={{ transform: `translateX(-${index * 100}%)` }}
          >
            {featured.map((review) => (
              <div key={review.id} className={styles.slide}>
                <div className={styles.reviewCardWrapper}>
                  <ReviewCard review={review} />
                </div>
              </div>
            ))}
          </div>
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

export default FeaturedReviewsSlideshow;