import { amazonLink } from '../lib/site';
import styles from './CheckPriceButton.module.css';

// Tells Google Analytics which button was clicked, so we can see which
// placement people actually use. Sends no personal data.
function trackClick(slug, placement) {
  if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
    window.gtag('event', 'affiliate_click', { product: slug || 'unknown', placement });
  }
}

export default function CheckPriceButton({ amazon, slug, placement = 'page', small = false, label = 'Check price on Amazon', id }) {
  const href = amazonLink(amazon);
  if (!href) return null;
  return (
    <a
      id={id}
      className={`${styles.button} ${small ? styles.small : ''}`}
      href={href}
      target="_blank"
      rel="sponsored nofollow noopener"
      onClick={() => trackClick(slug, placement)}
    >
      {label}
      <span className={styles.arrow} aria-hidden="true">→</span>
    </a>
  );
}
