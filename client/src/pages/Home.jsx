import { useState, useEffect, useRef } from 'react';
import styles from './Home.module.css';
import { Link } from 'react-router-dom';
import reviewData from '../data/reviews.json';
import ReviewCard from '../components/ReviewCard';

function Home() {
  const featuredOrder = [
    'apple-macbook-air-m4-2025',
    'yamaha-hs8',
    'ninja-ss151-blender',
    'tcl-55r646'
  ];
  const featured = featuredOrder
    .map(id => reviewData.find(r => r.id === id))
    .filter(Boolean);

  const [index, setIndex] = useState(0);
  const intervalRef = useRef(null); // 🔁 store interval ID

  const startAutoSlide = () => {
    clearInterval(intervalRef.current);
    intervalRef.current = setInterval(() => {
      setIndex(prev => (prev === featured.length - 1 ? 0 : prev + 1));
    }, 4000);
  };

  const prev = () => {
    setIndex(prevIndex => (prevIndex === 0 ? featured.length - 1 : prevIndex - 1));
    startAutoSlide(); // reset interval
  };

  const next = () => {
    setIndex(prevIndex => (prevIndex === featured.length - 1 ? 0 : prevIndex + 1));
    startAutoSlide(); // reset interval
  };

  useEffect(() => {
    startAutoSlide(); // Start on mount
    return () => clearInterval(intervalRef.current); // Cleanup
  }, [featured.length]);

  return (
    <div className={styles.wrapper}>
      <header className={styles.header}>
        <h1>Buying Times</h1>
        <p>Your trusted personal product opinions</p>
      </header>

      <main className={styles.main}>
        <section className={styles.featured}>
          <h2 className={styles.featuredTitle}>Featured Reviews</h2>

          <div className={styles.sliderWrapper}>
            <button className={`${styles.arrow} ${styles.left}`} onClick={prev}>‹</button>

            <div className={styles.sliderContainer}>
              <div
                className={styles.sliderTrack}
                style={{ transform: `translateX(-${index * 100}%)`, transition: 'transform 0.6s ease' }}
              >
                {featured.map((review) => (
                  <div key={review.id} className={styles.slide}>
                    <ReviewCard review={review} />
                  </div>
                ))}
              </div>
            </div>

            <button className={`${styles.arrow} ${styles.right}`} onClick={next}>›</button>
          </div>

          <Link to="/products" style={{ textDecoration: 'none' }} className={styles.ctaLink}>
            <button className={styles.browseBtn}>Browse All Reviews</button>
          </Link>
        </section>

        <section className={styles.newsletter}>
          <h2>Stay in the loop</h2>
          <form>
            <input type="email" placeholder="you@example.com" />
            <button type="submit">Subscribe</button>
          </form>
        </section>
      </main>

      <footer className={styles.footer}>
        &copy; {new Date().getFullYear()} Buying Times. All rights reserved.
      </footer>
    </div>
  );
}

export default Home;