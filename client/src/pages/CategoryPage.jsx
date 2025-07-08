import { Helmet } from 'react-helmet-async';
import { useParams, Link } from 'react-router-dom';
import reviewData from '../data/reviews.json';
import styles from './CategoryPage.module.css';
import ReviewCard from '../components/ReviewCard';

// Optional: Map subcategory slugs to clean display names
const subcategoryNames = {
  tv: 'Televisions',
  mice: 'Mice',
  keyboards: 'Keyboards',
  monitors: 'Monitors',
  speakers: 'Speakers',
  headphones: 'Headphones',
  printers: 'Printers',
  laptops: 'Laptops',
  storage: 'Storage',
  'studio-monitors': 'Studio Monitors',
  'air-fryers': 'Air Fryers',
  blenders: 'Blenders',
  backpacks: 'Backpacks',
};

// Format URL slugs into capitalized readable titles
function formatName(slug) {
  return slug.replace(/-/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());
}

function CategoryPage() {
  const { category, subcategory } = useParams();

  let filteredReviews = reviewData.filter((review) => review.category === category);
  if (subcategory) {
    filteredReviews = filteredReviews.filter((review) => review.subcategory === subcategory);
  }

  const grouped = {};
  if (!subcategory) {
    filteredReviews.forEach((review) => {
      const sub = review.subcategory || 'Other';
      if (!grouped[sub]) grouped[sub] = [];
      grouped[sub].push(review);
    });
  }

  // SEO-friendly titles
  const displayName = subcategory
    ? subcategoryNames[subcategory] || formatName(subcategory)
    : formatName(category);

  const description = subcategory
    ? `Browse honest reviews of the best ${displayName.toLowerCase()} for every need.`
    : `Explore our top-rated ${displayName.toLowerCase()} products, with detailed comparisons and insights.`;

  return (
    <div className={styles.container}>
      {/* ✅ SEO Meta Tags */}
      <Helmet>
        <title>{`${displayName} Reviews | The Buying Times`}</title>
        <meta name="description" content={description} />
        <link
          rel="canonical"
          href={`https://www.thebuyingtimes.com/products/${category}${subcategory ? `/${subcategory}` : ''}`}
        />
      </Helmet>

      <div className={styles.backWrap}>
        <Link to="/products" className={styles.backBtn}>← Back to Products</Link>
      </div>

      <h1 className={styles.pageTitle}>
        <span className={styles.red}>{displayName}</span>
      </h1>

      {subcategory ? (
        <div className={styles.grid}>
          {filteredReviews.map((item) => (
            <ReviewCard key={item.id} review={item} />
          ))}
        </div>
      ) : (
        Object.entries(grouped).map(([sub, items]) => (
          <div key={sub}>
            <h2 className={styles.subheading}>
              {subcategoryNames[sub] || formatName(sub)}
            </h2>
            <div className={styles.grid}>
              {items.map((item) => (
                <ReviewCard key={item.id} review={item} />
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}

export default CategoryPage;