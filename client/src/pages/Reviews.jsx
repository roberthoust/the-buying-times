import ReviewCard from '../components/ReviewCard';
import reviewData from '../data/reviews.json';

function Reviews() {
  // Optional: group by category
  const categories = [...new Set(reviewData.map(r => r.category))];

  return (
    <div style={{ padding: '2rem' }}>
      <h2>Product Reviews</h2>

      {categories.map((cat) => (
        <div key={cat}>
          <h3 style={{ marginTop: '2rem' }}>{cat.toUpperCase()}</h3>
          {reviewData
            .filter(r => r.category === cat)
            .map((item) => (
              <ReviewCard key={item.id} {...item} />
            ))}
        </div>
      ))}
    </div>
  );
}

export default Reviews;