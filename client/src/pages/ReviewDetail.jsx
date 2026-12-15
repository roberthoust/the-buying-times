import { useMemo } from "react";
import { useParams, Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { getReview, getAllReviews } from "../lib/reviews";
import styles from "./FullReview.module.css";

export default function ReviewDetail() {
  const { slug } = useParams();
  const review = slug ? getReview(slug) : undefined;
  const all = getAllReviews();

  if (!review) {
    return <p className={styles.container}>Review not found</p>;
  }

  // Derive fields with fallbacks to match legacy structure
  const image =
    review.media?.cover ?? `/images/reviews/${review.slug}/cover.jpg`;
  const link = review.affiliate?.url || review.link || "#";
  const contentBlocks =
    review.content ??
    review.sections?.map((s) => ({ title: s.heading, text: s.body })) ??
    [];

  const estimatedMinutes = useMemo(() => {
    const chars = contentBlocks.reduce(
      (acc, cur) => acc + (cur?.text?.length || 0),
      0
    );
    return Math.ceil(chars / 800);
  }, [contentBlocks]);

  const firstParagraph =
    contentBlocks.find((b) => b?.text)?.text || "";
  const description = (
    review.description ||
    firstParagraph.split(" ").slice(0, 35).join(" ") + "..."
  ).replace(/\.$/, "");

  const related = useMemo(() => {
    return all
      .filter(
        (r) =>
          r.category === review.category &&
          (r.slug ?? r.id) !== (review.slug ?? review.id)
      )
      .sort(() => 0.5 - Math.random())
      .slice(0, 3);
  }, [all, review.category, review.slug, review.id]);

  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: review.title,
    image: `https://thebuyingtimes.vercel.app${image.startsWith("/") ? image : `/${image}`}`,
    description,
    url: `https://thebuyingtimes.vercel.app/reviews/${review.slug ?? review.id}`,
    brand: review.brand ? { "@type": "Brand", name: review.brand } : undefined,
    review: typeof review.rating === "number" ? {
      "@type": "Review",
      reviewRating: {
        "@type": "Rating",
        ratingValue: review.rating,
        bestRating: "5"
      },
      author: { "@type": "Organization", name: "Buying Times" }
    } : undefined,
    aggregateRating: typeof review.rating === "number" ? {
      "@type": "AggregateRating",
      ratingValue: review.rating,
      reviewCount: 1
    } : undefined,
    offers: link && link !== "#" ? {
      "@type": "Offer",
      priceCurrency: "USD",
      url: link,
      availability: "https://schema.org/InStock"
    } : undefined
  };

  return (
    <article className={styles.container}>
      <Helmet>
        <title>{review.title} Review | The Buying Times</title>
        <meta name="description" content={description} />
        <link
          rel="canonical"
          href={`https://thebuyingtimes.vercel.app/reviews/${review.slug ?? review.id}`}
        />

        {/* Open Graph */}
        <meta
          property="og:title"
          content={`${review.title} Review | The Buying Times`}
        />
        <meta property="og:description" content={description} />
        <meta
          property="og:url"
          content={`https://thebuyingtimes.vercel.app/reviews/${review.slug ?? review.id}`}
        />
        <meta property="og:type" content="article" />
        <meta
          property="og:image"
          content={`https://thebuyingtimes.vercel.app${image.startsWith("/") ? image : `/${image}`}`}
        />

        {/* Twitter Card */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta
          name="twitter:title"
          content={`${review.title} Review | The Buying Times`}
        />
        <meta name="twitter:description" content={description} />
        <meta
          name="twitter:image"
          content={`https://thebuyingtimes.vercel.app${image.startsWith("/") ? image : `/${image}`}`}
        />

        {/* JSON-LD Structured Data */}
        <script type="application/ld+json">
          {JSON.stringify(productSchema)}
        </script>
      </Helmet>

      <header className={styles.header}>
        <h1 className={styles.title}>{review.title}</h1>
        {typeof review.rating === "number" && (
          <p className={styles.rating}>Rating: {review.rating} ⭐</p>
        )}
        <p className={styles.readTime}>
          Estimated read time: {estimatedMinutes} min
        </p>
      </header>

      <img
        src={image}
        alt={`Product image for ${review.title}`}
        className={styles.image}
      />

      <section className={styles.metaRow}>
        {review.category && (
          <span>
            <strong>Category:</strong> {review.category}
          </span>
        )}
        {review.subcategory && (
          <span>
            <strong>Subcategory:</strong> {review.subcategory}
          </span>
        )}
      </section>

      {contentBlocks.length > 3 && (
        <aside className={styles.toc}>
          <h2 className={styles.tocTitle}>
            <span className={styles.tocTitleAccent}>Review Summary</span> &amp; Key Insights
          </h2>
          <ul className={styles.tocList}>
            {contentBlocks
              .map((b, i) => ({ ...b, i }))
              .filter((b) => b.title)
              .map((b) => (
                <li key={`toc-${b.i}`} className={styles.tocItem}>
                  <button
                    className={styles.tocLink}
                    onClick={() => {
                      const el = document.getElementById(`section-${b.i}`);
                      if (el) {
                        const yOffset = -220;
                        const y =
                          el.getBoundingClientRect().top +
                          window.scrollY +
                          yOffset;
                        window.scrollTo({ top: y, behavior: "smooth" });
                      }
                    }}
                  >
                    {b.title}
                  </button>
                </li>
              ))}
          </ul>
        </aside>
      )}

      <section className={styles.content}>
        {contentBlocks.map((block, index) => (
          <div
            key={index}
            className={styles.contentBlock}
            id={block.title ? `section-${index}` : undefined}
          >
            {block.title && (
              <h3 className={styles.sectionTitle}>{block.title}</h3>
            )}
            {block.text && <p className={styles.paragraph}>{block.text}</p>}
          </div>
        ))}
      </section>

      {(review.pros?.length || review.cons?.length) && (
        <section className={styles.highlights}>
          {review.pros?.length ? (
            <div className={styles.highlightsBox}>
              <h4>Pros</h4>
              <ul>
                {review.pros.map((item, i) => (
                  <li key={`pro-${i}`}>{item}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {review.cons?.length ? (
            <div className={styles.highlightsBox}>
              <h4>Cons</h4>
              <ul>
                {review.cons.map((item, i) => (
                  <li key={`con-${i}`}>{item}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      )}

      {link && link !== "#" && (
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.button}
        >
          View on Amazon
        </a>
      )}

      {related.length > 0 && (
        <section className={styles.otherReviews}>
          <h3>
            More{" "}
            {review.category
              ? review.category.charAt(0).toUpperCase() + review.category.slice(1)
              : "Related"}{" "}
            Reviews
          </h3>
          <ul>
            {related.map((r) => (
              <li key={r.slug}>
                <Link to={`/reviews/${r.slug}`}>{r.title}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}