import { useParams } from 'react-router-dom';
import reviewData from '../data/reviews.json';
import styles from './FullReview.module.css';

function FullReview() {
  const { id } = useParams();
  const review = reviewData.find(r => r.id === id);

  if (!review) return <p className={styles.container}>Review not found</p>;

  return (
    <div className={styles.container}>
      <h2 className={styles.title}>{review.title}</h2>
      <img src={review.image} alt={review.title} className={styles.image} />
      <p className={styles.rating}>Rating: {review.rating} ⭐</p>

      {review.content.map((para, i) => (
        <p key={i} className={styles.paragraph}>{para}</p>
      ))}
        <div className={styles.highlights}>
            <div>
            <strong>Pros:</strong>
            <ul>
                {review.pros.map((item, i) => <li key={i}>{item}</li>)}
            </ul>
            </div>
            <div>
            <strong>Cons:</strong>
            <ul>
                {review.cons.map((item, i) => <li key={i}>{item}</li>)}
            </ul>
            </div>
        </div>

      <a href={review.link} target="_blank" rel="noopener noreferrer" className={styles.button}>
        View on Amazon
      </a>
    </div>
  );
}

export default FullReview;