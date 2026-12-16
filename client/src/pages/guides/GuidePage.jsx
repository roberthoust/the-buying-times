// /src/pages/guides/GuidePage.jsx
import { useParams, Link } from 'react-router-dom';
import { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import styles from './GuidePage.module.css';
import { AffiliateDisclosure } from '../../components/Notices';

const guides = import.meta.glob('/src/data/guides/*.json', { eager: true, import: 'default' });

function buildItemListLD(g) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "name": g.title,
    "description": g.description,
    "url": g.canonical,
    "itemListElement": g.items.map((it, i) => ({
      "@type": "ListItem",
      "position": i + 1,
      "item": {
        "@type": "Product",
        "name": it.name,
        "image": `https://buyingverdict.com${it.image}`,
        "description": it.blurb,
        "brand": { "@type": "Brand", "name": it.name.split(' ')[0] },
        "review": {
          "@type": "Review",
          "reviewRating": { "@type": "Rating", "ratingValue": String(it.rating), "bestRating": "5" },
          "author": { "@type": "Organization", "name": "Buying Verdict" }
        },
        "offers": {
          "@type": "Offer",
          "url": it.affiliateUrl,
          "availability": "https://schema.org/InStock",
          "priceCurrency": "USD"
        }
      }
    }))
  };
}

export default function GuidePage() {
  const { slug } = useParams();
  const guide = Object.values(guides).find(g => g.slug === slug);
  const [showHero, setShowHero] = useState(true);

  if (!guide) {
    return (
      <div className={styles.container}>
        <h1>Guide not found</h1>
        <div className={styles.backLink}><Link to="/guides">← Back to Guides</Link></div>
      </div>
    );
  }

  const ld = buildItemListLD(guide);

  return (
    <div className={styles.container}>
      <Helmet
        script={[{ type: 'application/ld+json', innerHTML: JSON.stringify(ld) }]}
      >
        <title>{guide.title} | Buying Verdict</title>
        <meta name="description" content={guide.description} />
        <meta property="og:title" content={`${guide.title} | Buying Verdict`} />
        <meta property="og:description" content={guide.description} />
        <meta property="og:url" content={guide.canonical} />
        <meta property="og:type" content="article" />
        <meta property="og:image" content={guide.ogImage} />
        <meta name="twitter:card" content="summary_large_image" />
        <link rel="canonical" href={guide.canonical} />
      </Helmet>

      <h1 className={styles.title}>{guide.title}</h1>
      {guide.heroImage && showHero ? (
        <img
          src={guide.heroImage}
          alt={guide.title}
          className={styles.hero}
          loading="lazy"
          onError={() => setShowHero(false)}
        />
      ) : null}
      <p className={styles.intro}>{guide.intro}</p>

      <AffiliateDisclosure />

      {/* Above-the-fold CTA */}
      <div className={styles.topCta}>
        <a href={guide.items[0].affiliateUrl} target="_blank" rel="sponsored nofollow noopener" className={styles.buyButton}>
          Check today’s top pick on Amazon
        </a>
      </div>

      <ul className={styles.grid}>
        {guide.items.map((it, i) => (
          <li key={i} className={styles.card}>
            <img src={it.image} alt={it.name} className={styles.image} />
            <div className={styles.content}>
              <h2 className={styles.product}>{i+1}. {it.name}</h2>
              <p className={styles.blurb}>{it.blurb}</p>
              {it.tags?.length ? <div className={styles.tags}>{it.tags.map(t => <span key={t} className={styles.tag}>{t}</span>)}</div> : null}
              <div className={styles.actions}>
                <a href={it.affiliateUrl} target="_blank" rel="sponsored nofollow noopener" className={styles.buyButton}>
                  Check price on Amazon
                </a>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {guide.ctaNote && <p className={styles.ctaNote}>{guide.ctaNote}</p>}

      {/* Bottom CTA */}
      <div className={styles.bottomCta}>
        <a href={guide.items[0].affiliateUrl} target="_blank" rel="sponsored nofollow noopener" className={styles.buyButton}>
          View top pick on Amazon
        </a>
      </div>

      <div className={styles.backLink}><Link to="/guides">← Back to Guides</Link></div>
    </div>
  );
}