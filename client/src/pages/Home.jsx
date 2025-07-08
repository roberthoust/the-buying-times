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
    'tcl-55r646',
  ];
  const featured = featuredOrder
    .map((id) => reviewData.find((r) => r.id === id))
    .filter(Boolean);

  const [index, setIndex] = useState(0);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);
  const intervalRef = useRef(null);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const startAutoSlide = () => {
    clearInterval(intervalRef.current);
    intervalRef.current = setInterval(() => {
      setIndex((prev) => (prev === featured.length - 1 ? 0 : prev + 1));
    }, 5500);
  };

  useEffect(() => {
    startAutoSlide();
    return () => clearInterval(intervalRef.current);
  }, [featured.length]);

  const prev = () => {
    setIndex((prevIndex) =>
      prevIndex === 0 ? featured.length - 1 : prevIndex - 1
    );
    startAutoSlide();
  };

  const next = () => {
    setIndex((prevIndex) =>
      prevIndex === featured.length - 1 ? 0 : prevIndex + 1
    );
    startAutoSlide();
  };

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
            {!isMobile && (
              <button className={`${styles.arrow} ${styles.left}`} onClick={prev}>
                ‹
              </button>
            )}

            <div className={styles.sliderContainer}>
              <div className={styles.sliderTrack} style={{
                transform: window.innerWidth > 768 ? `translateX(-${index * 100}%)` : undefined
              }}>
                {featured.map((review, i) => (
                  <div
                    key={review.id}
                    className={`${styles.slide} ${window.innerWidth <= 768 && index === i ? styles.active : ''}`}
                  >
                    <ReviewCard review={review} />
                  </div>
                ))}
              </div>
            </div>

            {!isMobile && (
              <button className={`${styles.arrow} ${styles.right}`} onClick={next}>
                ›
              </button>
            )}
          </div>

          <Link to="/products" className={styles.ctaLink}>
            <button className={styles.browseBtn}>Browse All Reviews</button>
          </Link>
        </section>
      </main>
    </div>
  );
}

export default Home;