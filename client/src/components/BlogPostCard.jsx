// components/BlogPostCard.jsx
import { Link } from 'react-router-dom';
import styles from './BlogPostCard.module.css';

function BlogPostCard({ title, summary, slug, date }) {
  return (
    <div className={styles.card}>
      <div className={styles.content}>
        <h2 className={styles.title}>{title}</h2>
        <p className={styles.summary}>{summary}</p>
        {date && <p className={styles.meta}>Published {date}</p>}
        <Link to={`/blog/${slug}`} className={styles.readMore}>
          Read More →
        </Link>
      </div>
    </div>
  );
}

export default BlogPostCard;