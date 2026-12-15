import { useParams } from 'react-router-dom';
import reviewData from '../data/reviews.json';
import styles from './FullReview.module.css';
import { Helmet } from 'react-helmet-async';

function FullReview() {
  const { id } = useParams();
  const review = reviewData.find(r => r.id === id);

  if (!review) {
    return <p className={styles.container}>Review not found</p>;
  }

  const estimatedMinutes = Math.ceil(
    review.content.reduce((acc, cur) => acc + cur.text.length, 0) / 800
  );

  const related = reviewData
    .filter(r => r.category === review.category && r.id !== id)
    .sort(() => 0.5 - Math.random())
    .slice(0, 3);

  const firstParagraph = review.content.find(block => block.text)?.text || '';
  const description = (review.description || firstParagraph.split(' ').slice(0, 35).join(' ') + '...').replace(/\.$/, '');

  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    "name": review.title,
    "image": `https://thebuyingtimes.vercel.app${review.image}`,
    "description": description,
    "url": `https://thebuyingtimes.vercel.app/reviews/${review.id}`,
    "brand": {
      "@type": "Brand",
      "name": review.brand || "Unknown"
    },
    "review": {
      "@type": "Review",
      "reviewRating": {
        "@type": "Rating",
        "ratingValue": review.rating,
        "bestRating": "5"
      },
      "author": {
        "@type": "Organization",
        "name": "Buying Times"
      }
    },
    "aggregateRating": {
      "@type": "AggregateRating",
      "ratingValue": review.rating,
      "reviewCount": 1
    },
    "offers": {
      "@type": "Offer",
      "priceCurrency": "USD",
      "url": review.link,
      "availability": "https://schema.org/InStock"
    }
  };

  return (
    <article className={styles.container}>
      <Helmet>
        <title>{review.title} Review | The Buying Times</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={`https://thebuyingtimes.vercel.app/reviews/${review.id}`} />

        {/* Open Graph */}
        <meta property="og:title" content={`${review.title} Review | The Buying Times`} />
        <meta property="og:description" content={description} />
        <meta property="og:url" content={`https://thebuyingtimes.vercel.app/reviews/${review.id}`} />
        <meta property="og:type" content="article" />
        <meta property="og:image" content={`https://thebuyingtimes.vercel.app${review.image}`} />

        {/* Twitter Card */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={`${review.title} Review | The Buying Times`} />
        <meta name="twitter:description" content={description} />
        <meta name="twitter:image" content={`https://thebuyingtimes.vercel.app${review.image}`} />

        {/* JSON-LD Structured Data */}
        <script type="application/ld+json">{JSON.stringify(productSchema)}</script>
      </Helmet>

      <header className={styles.header}>
        <h1 className={styles.title}>{review.title}</h1>
        <p className={styles.rating}>Rating: {review.rating} ⭐</p>
        <p className={styles.readTime}>Estimated read time: {estimatedMinutes} min</p>
      </header>

      <img
        src={review.image}
        alt={`Product image for ${review.title}`}
        className={styles.image}
      />

      <section className={styles.metaRow}>
        <span><strong>Category:</strong> {review.category}</span>
        <span><strong>Subcategory:</strong> {review.subcategory}</span>
      </section>

      {review.content.length > 3 && (
        <aside className={styles.toc}>
          <h2 className={styles.tocTitle}>
            <span className={styles.tocTitleAccent}>Review Summary</span> & Key Insights
          </h2>
          <ul className={styles.tocList}>
            {review.content.filter(block => block.title).map((block, i) => (
              <li key={`toc-${i}`} className={styles.tocItem}>
                <button
                  className={styles.tocLink}
                  onClick={() => {
                    const el = document.getElementById(`section-${i}`);
                    if (el) {
                      const yOffset = -220;
                      const y = el.getBoundingClientRect().top + window.scrollY + yOffset;
                      window.scrollTo({ top: y, behavior: 'smooth' });
                    }
                  }}
                >
                  {block.title}
                </button>
              </li>
            ))}
          </ul>
        </aside>
      )}

      <section className={styles.content}>
        {review.content.map((block, index) => (
          <div
            key={index}
            className={styles.contentBlock}
            id={block.title ? `section-${index}` : undefined}
          >
            {block.title && <h3 className={styles.sectionTitle}>{block.title}</h3>}
            {block.text && <p className={styles.paragraph}>{block.text}</p>}
          </div>
        ))}
      </section>

      <section className={styles.highlights}>
        <div className={styles.highlightsBox}>
          <h4>Pros</h4>
          <ul>
            {review.pros.map((item, i) => (
              <li key={`pro-${i}`}>{item}</li>
            ))}
          </ul>
        </div>
        <div className={styles.highlightsBox}>
          <h4>Cons</h4>
          <ul>
            {review.cons.map((item, i) => (
              <li key={`con-${i}`}>{item}</li>
            ))}
          </ul>
        </div>
      </section>

      <a
        href={review.link}
        target="_blank"
        rel="noopener noreferrer"
        className={styles.button}
      >
        View on Amazon
      </a>

      {related.length > 0 && (
        <section className={styles.otherReviews}>
          <h3>More {review.category.charAt(0).toUpperCase() + review.category.slice(1)} Reviews</h3>
          <ul>
            {related.map(r => (
              <li key={r.id}>
                <a href={`/reviews/${r.id}`}>{r.title}</a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

export default FullReview;