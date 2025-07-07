import styles from './UltimateHomeOffice2025.module.css';
import { Link } from 'react-router-dom';

function HomeOffice2025() {
  return (
    <div className={styles.container}>
      <h1 className={styles.title}>Ultimate Home Office Guide: 2025</h1>
      <p className={styles.intro}>
        Create a sleek, efficient workspace with essentials that complement one another in style and performance. Whether you’re working from home, freelancing, or studying, this guide highlights the best gear to keep you productive and inspired.
      </p>

      <section className={styles.section}>
        <h2>Laptop: Apple MacBook Air (2025, M4)</h2>
        <p>
          The <Link to="/reviews/apple-macbook-air-m4-2025">MacBook Air 2025</Link> remains the top choice for modern professionals. Its blazing-fast M4 chip, stunning Retina display, and unbeatable battery life make it perfect for work, study, or content creation.
        </p>
      </section>

      <section className={styles.section}>
        <h2>Storage: Samsung T5 2TB Portable SSD</h2>
        <p>
          For fast and reliable backups, the <Link to="/reviews/samsung-t5-2tb">Samsung T5 SSD</Link> is a must-have. Its compact design and USB-C support make it the perfect companion for the MacBook Air.
        </p>
      </section>

        <section className={styles.section}>
        <h2>Audio: Sony WH-1000XM5 Headphones</h2>
        <p>
            For an office that values both great audio and minimal clutter, the <a href="https://www.amazon.com/dp/B0B2GH2ZHR" target="_blank" rel="noopener noreferrer">Sony WH-1000XM5</a> is a top-tier choice. These wireless noise-canceling headphones deliver detailed, immersive sound with long battery life—perfect for deep work, calls, and casual listening.
        </p>
        <p>
            Prefer something more budget-friendly? The <strong>Bose QuietComfort 45</strong> and <strong>Apple AirPods Max</strong> are excellent alternatives that pair seamlessly with macOS.
        </p>
</section>

      <section className={styles.section}>
        <h2>Chair: Hbada Ergonomic Office Chair</h2>
        <p>
          The <a href="https://www.amazon.com/dp/B082XJHZ52" target="_blank" rel="noopener noreferrer">Hbada Ergonomic Chair</a> offers excellent lumbar support, adjustable height, and breathable mesh—ideal for long work sessions without breaking the bank.
        </p>
      </section>

      <section className={styles.section}>
        <h2>Desk: CubiCubi Modern 55” Writing Desk</h2>
        <p>
          The <a href="https://www.amazon.com/dp/B086PBDK7Z" target="_blank" rel="noopener noreferrer">CubiCubi 55” Desk</a> is simple, sturdy, and budget-friendly. With a sleek black frame and ample space for your laptop and accessories, it’s a smart choice for minimal setups.
        </p>
      </section>

      <div className={styles.backLink}>
        <Link to="/guides">← Back to Guides</Link>
      </div>
    </div>
  );
}

export default HomeOffice2025;