import { Link } from 'react-router-dom';
import styles from './ReviewCard.module.css';

function ReviewCard({ review }) {
  const { id, title, image, rating, pros, cons, link } = review;

  return (
    <article className={styles.card}>
      <img
        src={image}
        alt={`Product image for ${title}`}
        className={styles.image}
        loading="lazy"
      />

      <h3 className={styles.cardTitle}>
        <Link to={`/reviews/${id}`} className={styles.cardTitleLink}>
          {title}
        </Link>
      </h3>

      <div className={styles.ratingBadge}>
        {rating} / 5
      </div>

      <div className={styles.highlights}>
        <div className={styles.pros}>
          <h4 className={styles.highlightTitle}>Pros</h4>
          <ul className={styles.highlightList}>
            {(pros || []).slice(0, 3).map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
        <div className={styles.cons}>
          <h4 className={styles.highlightTitle}>Cons</h4>
          <ul className={styles.highlightList}>
            {(cons || []).slice(0, 3).map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className={styles.actions}>
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.button}
          aria-label={`View ${title} on Amazon`}
        >
          View on Amazon
        </a>
        <Link
          to={`/reviews/${id}`}
          className={styles.buttonOutline}
          aria-label={`Read full review of ${title}`}
        >
          Full Review
        </Link>
      </div>
    </article>
  );
}

export default ReviewCard;