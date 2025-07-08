import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import styles from './Guides.module.css';

function Guides() {
  const guides = [
    {
      title: 'Ultimate Home Office 2025',
      description:
        'A modern and powerful work-from-home setup featuring top-rated gear that works together seamlessly.',
      slug: 'ultimate-home-office-2025'
    },
    // Add more guides here as needed
  ];

  return (
    <div className={styles.container}>
      <Helmet>
        <title>Product Buying Guides | The Buying Times</title>
        <meta
          name="description"
          content="Curated guides to help you find the best tech, home, and lifestyle products. Get expert recommendations on home offices, productivity gear, and more."
        />
        <link rel="canonical" href="https://www.thebuyingtimes.com/guides" />
      </Helmet>

      <h1 className={styles.pageTitle}>Product Guides</h1>
      <p className={styles.intro}>
        Explore curated setups designed to maximize comfort, productivity, and style—tailored to your lifestyle and goals.
      </p>

      <div className={styles.guideList}>
        {guides.map((guide) => (
          <div key={guide.slug} className={styles.guideCard}>
            <h2 className={styles.guideTitle}>{guide.title}</h2>
            <p className={styles.guideDescription}>{guide.description}</p>
            <Link to={`/guides/${guide.slug}`} className={styles.readMore}>
              View Guide →
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}

export default Guides;