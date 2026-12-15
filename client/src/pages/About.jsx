import { Helmet } from 'react-helmet-async';
import styles from './About.module.css';

function About() {
  return (
    <div className={styles.container}>
      <Helmet>
        <title>About | Buying Times</title>
        <meta
          name="description"
          content="Buying Times is a trusted resource for honest product reviews and curated guides, helping shoppers make smarter purchasing decisions with confidence."
        />
        <link rel="canonical" href="https://thebuyingtimes.vercel.app/about" />
      </Helmet>

      <h1 className={styles.title}>About Buying Times</h1>

      <p className={styles.paragraph}>
        <strong>Buying Times</strong> is an independent review site focused on helping people find the right products through honest insights, curated comparisons, and practical advice.
      </p>

      <p className={styles.paragraph}>
        We specialize in tech, kitchen, home, and lifestyle gear—highlighting only what’s worth your time and money. Each review and guide is carefully written to cut through marketing fluff and deliver real, useful information.
      </p>

      <p className={styles.paragraph}>
        Whether you're upgrading your workspace, choosing your next appliance, or picking the perfect gift, our goal is to help you buy smarter—not just more.
      </p>

      <p className={styles.paragraph}>
        Explore our <strong>Product Reviews</strong>, check out detailed <strong>Buying Guides</strong>, and browse the <strong>Blog</strong> for helpful tips and explainers. Got feedback? Head over to our <strong>Contact</strong> page—we’d love to hear from you.
      </p>
    </div>
  );
}

export default About;