import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import styles from './UltimateHomeOffice2025.module.css';

function HomeOffice2025() {
  return (
    <div className={styles.container}>
      <Helmet>
        <title>Ultimate Home Office Setup 2025 | The Buying Times</title>
        <meta
          name="description"
          content="Discover the best gear for a modern home office in 2025. Our curated guide features top-rated laptops, headphones, chairs, desks, and storage—all selected to boost your productivity and style."
        />
        <meta property="og:title" content="Ultimate Home Office Setup 2025 | The Buying Times" />
        <meta property="og:description" content="Discover the top home office gear of 2025, including the latest MacBook, electric standing desk, ergonomic chair, headphones, and storage options." />
        <meta property="og:url" content="https://www.thebuyingtimes.com/guides/ultimate-home-office-2025" />
        <meta property="og:type" content="article" />
        <link rel="canonical" href="https://www.thebuyingtimes.com/guides/ultimate-home-office-2025" />
      </Helmet>

      <h1 className={styles.title}>Ultimate Home Office Guide: 2025</h1>
      <p className={styles.intro}>
        Create a sleek, efficient workspace with essentials that complement one another in style and performance. Whether you're working from home, freelancing, or studying, this guide highlights top-rated gear to keep you productive and inspired.
      </p>

      <section className={styles.section}>
        <h2>Laptop: Apple MacBook Air (2025, M4)</h2>
        <p>
          The <Link to="/reviews/apple-macbook-air-m4-2025">MacBook Air 2025</Link> is our top pick for modern professionals. Its blazing-fast M4 chip, stunning Retina display, and unbeatable battery life make it ideal for everything from deep work to casual browsing.
        </p>
      </section>

      <section className={styles.section}>
        <h2>Storage: Samsung T5 2TB Portable SSD</h2>
        <p>
          Need fast and reliable backups? The <Link to="/reviews/samsung-t5-2tb">Samsung T5 SSD</Link> is compact, durable, and USB-C compatible—perfect for creators and professionals who want reliable storage on the go.
        </p>
      </section>

      <section className={styles.section}>
        <h2>Audio: Bose QuietComfort Wireless Headphones</h2>
        <p>
          When it comes to comfort and sound quality, the <a href="https://amzn.to/44QH9Pt" target="_blank" rel="noopener noreferrer">Bose QuietComfort Bluetooth Headphones</a> strike the perfect balance. With excellent active noise cancellation, all-day comfort, and clear call quality, they’re a fantastic choice for focused work and meetings.
        </p>
      </section>

      <section className={styles.section}>
        <h2>Chair: Steelcase Series 1 Office Chair</h2>
        <p>
          For serious ergonomic support and lasting durability, the <a href="https://amzn.to/45Yy8VK" target="_blank" rel="noopener noreferrer">Steelcase Series 1 Chair (Licorice)</a> is a top-tier option. Its adjustable lumbar support, hard floor casters, and breathable design make it a worthy investment for daily comfort.
        </p>
      </section>

      <section className={styles.section}>
        <h2>Desk: SHW 55-Inch L-Shaped Electric Standing Desk</h2>
        <p>
          The <a href="https://amzn.to/405vA4k" target="_blank" rel="noopener noreferrer">SHW 55” L-Shaped Electric Standing Desk</a> offers generous workspace, programmable height presets, and a sturdy black frame. It's a smart choice for multitaskers who want ergonomic flexibility with modern style.
        </p>
      </section>

      {/* === BUY BUTTONS === */}
        <section className={styles.buySection}>
        <h2>Buy the Gear</h2>
        <p className={styles.buyIntro}>
            Explore or purchase everything featured in this home office setup:
        </p>
        <ul className={styles.buyList}>
            <li className={styles.buyItem}>
            <span className={styles.itemLabel}>💻 MacBook Air M4 (2025)</span>
            <div className={styles.linkRow}>
                <Link to="/reviews/apple-macbook-air-m4-2025" className={styles.buyButtonOutline}>
                Read Review
                </Link>
                <a
                href="https://amzn.to/44PNZVr"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.buyButton}
                >
                Buy on Amazon
                </a>
            </div>
            </li>

            <li className={styles.buyItem}>
            <span className={styles.itemLabel}>💾 Samsung T5 SSD</span>
            <div className={styles.linkRow}>
                <Link to="/reviews/samsung-t5-2tb" className={styles.buyButtonOutline}>
                Read Review
                </Link>
                <a
                href="https://amzn.to/4li3bAJ"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.buyButton}
                >
                Buy on Amazon
                </a>
            </div>
            </li>

            <li className={styles.buyItem}>
            <span className={styles.itemLabel}>🎧 Bose QuietComfort Headphones</span>
            <div className={styles.linkRow}>
                <a
                href="https://amzn.to/44QH9Pt"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.buyButton}
                >
                Buy on Amazon
                </a>
            </div>
            </li>

            <li className={styles.buyItem}>
            <span className={styles.itemLabel}>💺 Steelcase Series 1 Chair</span>
            <div className={styles.linkRow}>
                <a
                href="https://amzn.to/45Yy8VK"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.buyButton}
                >
                Buy on Amazon
                </a>
            </div>
            </li>

            <li className={styles.buyItem}>
            <span className={styles.itemLabel}>🧍 SHW Standing Desk</span>
            <div className={styles.linkRow}>
                <a
                href="https://amzn.to/405vA4k"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.buyButton}
                >
                Buy on Amazon
                </a>
            </div>
            </li>
        </ul>
        </section>

      <div className={styles.backLink}>
        <Link to="/guides">← Back to Guides</Link>
      </div>
    </div>
  );
}

export default HomeOffice2025;