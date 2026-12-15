import { useState, useMemo } from "react";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";
import { getAllReviews } from "../lib/reviews";
import styles from "./Reviews.module.css";

function formatText(str = "") {
  return String(str).replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function ReviewsList() {
  const reviews = getAllReviews();

  // Build grouped {category: {subcategory: [reviews...]}}
  const grouped = useMemo(() => {
    const g = {};
    for (const r of reviews) {
      const cat = r.category || "other";
      const sub = r.subcategory || "other";
      if (!g[cat]) g[cat] = {};
      if (!g[cat][sub]) g[cat][sub] = [];
      g[cat][sub].push(r);
    }
    return g;
  }, [reviews]);

  const categoryKeys = Object.keys(grouped);
  const initialCategory = categoryKeys[0] ?? "other";
  const initialSubcategory = grouped[initialCategory] ? Object.keys(grouped[initialCategory])[0] : "other";

  const [activeCategory, setActiveCategory] = useState(initialCategory);
  const [activeSubcategory, setActiveSubcategory] = useState(initialSubcategory);

  const subcategoryKeys = grouped[activeCategory] ? Object.keys(grouped[activeCategory]) : [];

  // Schema for the collection page
  const allFlat = useMemo(() => {
    // Flatten all grouped lists to one array
    return categoryKeys.flatMap((cat) => Object.values(grouped[cat]).flat());
  }, [grouped, categoryKeys]);

  const productListSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Product Reviews – The Buying Times",
    description:
      "Explore honest product reviews for tech, kitchen, home, and lifestyle gear to help you buy smarter.",
    url: "https://thebuyingtimes.vercel.app/reviews",
    mainEntity: allFlat.map((item, i) => ({
      "@type": "Product",
      name: item.title,
      image:
        item.media?.cover ??
        `https://thebuyingtimes.vercel.app/images/reviews/${item.slug}/cover.jpg`,
      url: `https://thebuyingtimes.vercel.app/reviews/${item.slug}`,
      description: item.description || `Review of ${item.title}`,
      brand: item.brand ? { "@type": "Brand", name: item.brand } : undefined,
      aggregateRating:
        typeof item.rating === "number"
          ? { "@type": "AggregateRating", ratingValue: item.rating, reviewCount: 1 }
          : undefined,
      position: i + 1,
    })),
  };

  return (
    <div className={styles.container}>
      <Helmet>
        <title>Explore Product Reviews | The Buying Times</title>
        <meta
          name="description"
          content="Honest, in-depth reviews of top-rated tech, kitchen, home, and lifestyle products. Compare and discover the best gear to buy with confidence."
        />
        <link rel="canonical" href="https://thebuyingtimes.vercel.app/reviews" />
        <meta property="og:title" content="Explore Product Reviews | The Buying Times" />
        <meta
          property="og:description"
          content="Browse honest reviews across categories like tech, kitchen, and lifestyle gear."
        />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://thebuyingtimes.vercel.app/reviews" />
        <meta property="og:image" content="https://thebuyingtimes.vercel.app/images/logo_og_size.png" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Explore Product Reviews | The Buying Times" />
        <meta
          name="twitter:description"
          content="Browse honest product reviews across tech, kitchen, and lifestyle categories."
        />
        <meta name="twitter:image" content="https://thebuyingtimes.vercel.app/images/logo_og_size.png" />
        <script type="application/ld+json">{JSON.stringify(productListSchema)}</script>
      </Helmet>

      <h1 className={styles.pageTitle}>Explore Product Reviews</h1>
      <p className={styles.description}>
        In-depth, honest reviews to help you make confident buying decisions.
      </p>

      {/* Category Tabs */}
      <div className={styles.categoryTabs}>
        {categoryKeys.map((cat) => (
          <button
            key={cat}
            className={`${styles.tabBtn} ${activeCategory === cat ? styles.active : ""}`}
            onClick={() => {
              setActiveCategory(cat);
              const firstSub = Object.keys(grouped[cat])[0];
              setActiveSubcategory(firstSub);
            }}
          >
            {formatText(cat)}
          </button>
        ))}
      </div>

      {/* Subcategory + Grid */}
      <div className={styles.contentBlock}>
        {subcategoryKeys.length > 0 && (
          <div className={styles.subcategoryButtons}>
            {subcategoryKeys.map((sub) => (
              <button
                key={sub}
                className={`${styles.subcategoryBtn} ${
                  activeSubcategory === sub ? styles.active : ""
                }`}
                onClick={() => setActiveSubcategory(sub)}
              >
                {formatText(sub)}
              </button>
            ))}
          </div>
        )}

        {grouped[activeCategory] && grouped[activeCategory][activeSubcategory] ? (
          <div className={styles.grid}>
            {grouped[activeCategory][activeSubcategory].map((review) => {
              const img =
                review.media?.cover ??
                `/images/reviews/${review.slug}/cover.jpg`;
              return (
                <div key={review.slug} className={styles.card}>
                  <img src={img} alt={review.title} loading="lazy" />
                  <h3>{review.title}</h3>
                  {typeof review.rating === "number" && (
                    <div className={styles.ratingBadge}>{review.rating} / 5</div>
                  )}
                  <Link to={`/reviews/${review.slug}`} className={styles.button}>
                    Read Full Review
                  </Link>
                </div>
              );
            })}
          </div>
        ) : (
          <p style={{ textAlign: "center" }}>
            No products found in this subcategory.
          </p>
        )}
      </div>

      <div style={{ textAlign: "center", marginTop: "4rem" }}>
        <Link to="/" className={styles.button}>
          ← Back to Home
        </Link>
      </div>
    </div>
  );
}