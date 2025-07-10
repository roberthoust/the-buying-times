// src/components/PostExcerpt.jsx
import { Link } from 'react-router-dom';
import styles from './PostExcerpt.module.css';

function PostExcerpt({ title, excerpt, link, category }) {
  return (
    <article className={styles.card}>
      <div className={styles.header}>
        <span className={styles.category}>{category}</span>
      </div>

      <h3 className={styles.title}>
        <Link to={link} className={styles.titleLink}>
          {title}
        </Link>
      </h3>

      <p className={styles.excerpt}>{excerpt}</p>

      <Link to={link} className={styles.readMore}>
        Keep Reading →
      </Link>
    </article>
  );
}

export default PostExcerpt;