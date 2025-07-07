  import { Link } from 'react-router-dom';
  import styles from './ReviewCard.module.css';

  function ReviewCard({ review }) {
    const { id, title, image, rating, pros, cons, link } = review;

    return (
      <div className={styles.card}>
        <img src={image} alt={title} className={styles.image} />
        <h3>{title}</h3>
        <p className={styles.rating}>Rating: {rating} ⭐</p>

        <div className={styles.highlights}>
          <div>
            <strong>Pros:</strong>
            <ul>{(pros || []).map((item, i) => <li key={i}>{item}</li>)}</ul>
          </div>
          <div>
            <strong>Cons:</strong>
            <ul>{(cons || []).map((item, i) => <li key={i}>{item}</li>)}</ul>
          </div>
        </div>

        <div className={styles.actions}>
          <a href={link} target="_blank" rel="noopener noreferrer" className={styles.button}>View on Amazon</a>
          <Link to={`/reviews/${id}`} className={styles.buttonOutline}>Full Review</Link>
        </div>
      </div>
    );
  }

  export default ReviewCard;