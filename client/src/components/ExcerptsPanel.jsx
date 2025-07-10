// src/components/ExcerptsPanel.jsx
import { Link } from 'react-router-dom';
import styles from './ExcerptsPanel.module.css';

function ExcerptsPanel({ type }) {
  if (type === 'guides') {
    return (
      <div className={styles.column}>
        <h3 className={styles.heading}>Guides</h3>
        <div className={styles.excerpt}>
          <p>
            Building the perfect home office in 2025 isn’t about buying everything—it’s about buying smart. We lay out the essentials.
          </p>
          <Link to="/guides/ultimate-home-office-2025" className={styles.readMore}>Read Guide →</Link>
        </div>

        <div className={styles.excerpt}>
          <p>
            Not sure what blender fits your lifestyle? Our research-driven guide breaks it down by use case and power needs.
          </p>
          <Link to="/blog/how-to-choose-a-blender" className={styles.readMore}>Read Guide →</Link>
        </div>
      </div>
    );
  }

  if (type === 'blogs') {
    return (
      <div className={styles.column}>
        <h3 className={styles.heading}>Latest Blogs</h3>
        <div className={styles.excerpt}>
          <p>
            Air fryers are everywhere—but what separates a good one from a noisy, undercooked mess? Here's what we found.
          </p>
          <Link to="/blog/what-makes-a-good-air-fryer" className={styles.readMore}>Keep Reading →</Link>
        </div>

        <div className={styles.excerpt}>
          <p>
            Choosing an SSD shouldn't feel like solving a puzzle. This post walks through real-world choices for size, speed, and reliability.
          </p>
          <Link to="/blog/how-to-choose-best-ssd" className={styles.readMore}>Keep Reading →</Link>
        </div>
      </div>
    );
  }

  return null; // fallback if no type is passed
}

export default ExcerptsPanel;