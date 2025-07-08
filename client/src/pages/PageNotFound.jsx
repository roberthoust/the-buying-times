import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import styles from './PageNotFound.module.css';

function NotFound() {
  return (
    <div className={styles.container}>
      <Helmet>
        <title>404 Not Found | Buying Times</title>
        <meta name="description" content="The page you are looking for does not exist. Browse our reviews and guides to find what you need." />
        <meta name="robots" content="noindex" />
      </Helmet>

      <h1 className={styles.code}>404</h1>
      <h2 className={styles.title}>Page Not Found</h2>
      <p className={styles.message}>
        Sorry, the page you were looking for doesn’t exist or may have moved.
      </p>

      <Link to="/" className={styles.homeBtn}>← Back to Homepage</Link>
    </div>
  );
}

export default NotFound;