import { useParams, Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { getReview, getAllReviews } from "../lib/reviews";

// "air-fryers" -> "air fryers" for section labels
const label = (s = '') => s.replace(/-/g, ' ');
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

  const chars = contentBlocks.reduce(
    (acc, cur) => acc + (cur?.text?.length || 0),
    0
  );
  const estimatedMinutes = Math.ceil(chars / 800);

  const firstParagraph =
    contentBlocks.find((b) => b?.text)?.text || "";
  const description = (
    review.description ||
    firstParagraph.split(" ").slice(0, 35).join(" ") + "..."
  ).replace(/\.$/, "");

  // First sentence of the final section, used as the summary under the headline
  const lastText = contentBlocks[contentBlocks.length - 1]?.text || "";
  const verdictLine = lastText.split(/(?<=\.)\s/)[0];

  const related = all
    .filter(
      (r) =>
        r.category === review.category &&
        (r.slug ?? r.id) !== (review.slug ?? review.id)
    )
    .sort(() => 0.5 - Math.random())
    .slice(0, 4);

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
        <p className={styles.breadcrumb}>
          <Link to="/reviews">Reviews</Link>
          {review.category && review.subcategory && (
            <>
              {" › "}
              <Link to={`/reviews/${review.category}/${review.subcategory}`}>
                {label(review.subcategory)}
              </Link>
            </>
          )}
        </p>
        <span className="kicker">Review</span>
        <h1 className={styles.title}>{review.title}</h1>
        {verdictLine && <p className={styles.dek}>{verdictLine}</p>}
        <p className={styles.byline}>
          By The Buying Times · {estimatedMinutes} min read
        </p>
      </header>

      <figure className={styles.figure}>
        <img
          src={image}
          alt={`Product image for ${review.title}`}
          className={styles.image}
        />
      </figure>

      <div className={styles.columns}>
        <section className={styles.content}>
          {contentBlocks.map((block, index) => (
            <div
              key={index}
              className={styles.contentBlock}
              id={block.title ? `section-${index}` : undefined}
            >
              {block.title && (
                <h2 className={styles.sectionTitle}>{block.title}</h2>
              )}
              {block.text && <p className={styles.paragraph}>{block.text}</p>}
            </div>
          ))}
        </section>

        <aside className={styles.sidebar}>
          <div className={styles.verdict}>
            <h2 className={styles.verdictLabel}>The Verdict</h2>
            {typeof review.rating === "number" && (
              <p className={styles.score}>
                {review.rating.toFixed(1)} <span>out of 5</span>
              </p>
            )}

            {review.pros?.length ? (
              <div className={styles.highlightsBox}>
                <h3>What we like</h3>
                <ul>
                  {review.pros.map((item, i) => (
                    <li key={`pro-${i}`}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {review.cons?.length ? (
              <div className={styles.highlightsBox}>
                <h3>What we don’t</h3>
                <ul>
                  {review.cons.map((item, i) => (
                    <li key={`con-${i}`}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {link && link !== "#" && (
              <>
                <a
                  href={link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.button}
                >
                  Check price on Amazon
                </a>
                <p className={styles.disclosure}>
                  We may earn a commission when you buy through links on our site.
                </p>
              </>
            )}
          </div>

          {contentBlocks.length > 3 && (
            <nav className={styles.toc} aria-label="In this review">
              <h2 className={styles.verdictLabel}>In this review</h2>
              <ul>
                {contentBlocks
                  .map((b, i) => ({ ...b, i }))
                  .filter((b) => b.title)
                  .map((b) => (
                    <li key={`toc-${b.i}`}>
                      <button
                        className={styles.tocLink}
                        onClick={() => {
                          const el = document.getElementById(`section-${b.i}`);
                          if (el) {
                            const y =
                              el.getBoundingClientRect().top + window.scrollY - 80;
                            window.scrollTo({ top: y, behavior: "smooth" });
                          }
                        }}
                      >
                        {b.title}
                      </button>
                    </li>
                  ))}
              </ul>
            </nav>
          )}
        </aside>
      </div>

      {related.length > 0 && (
        <section className={styles.otherReviews}>
          <h2 className="section-label">
            More in{" "}
            {review.category
              ? review.category.charAt(0).toUpperCase() + review.category.slice(1)
              : "Reviews"}
          </h2>
          <div className={styles.relatedGrid}>
            {related.map((r) => (
              <Link key={r.slug} to={`/reviews/${r.slug}`} className={styles.relatedCard}>
                <img
                  src={r.image ?? `/images/reviews/${r.slug}/cover.jpg`}
                  alt={r.title}
                  loading="lazy"
                />
                {r.subcategory && <span className="kicker">{label(r.subcategory)}</span>}
                <span className={styles.relatedHed}>{r.title}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}