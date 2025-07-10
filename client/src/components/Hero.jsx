import { Link } from 'react-router-dom';
import styles from './Hero.module.css';

function Hero() {
  return (
    <section className={styles.heroSection}>
      <div className={styles.heroContent}>
        {/* Left: Logo */}
        <div className={styles.logoBlock}>
          <img
            src="/images/TheBuyingTimes_Logo_Original_Size_TRANSPARENT.png"
            alt="The Buying Times Logo"
            className={styles.logo}
          />
        </div>

        {/* Right: Tagline + Buttons */}
        <div className={styles.textBlock}>
          <p className={styles.tagline}>
            Real opinions, helpful guides, and researched picks.
            <br />
            We keep it simple so you can buy with confidence.
          </p>

          <div className={styles.buttonRow}>
            <Link to="/products" className={styles.buttonFilled}>
              Browse Reviews
            </Link>
            <Link to="/guides" className={styles.buttonOutline}>
              Explore Guides
            </Link>
            <Link to="/blog" className={styles.buttonOutline}>
              Browse Blogs
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export default Hero;