import { amazonLink } from '../lib/site';
import { trackStoreClick } from '../lib/analytics';
import styles from './CheckPriceButton.module.css';

// Every link to a store goes through this button, so every store click is
// counted in Google Analytics (see lib/analytics.js). placement says which
// button on the page it was.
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
      onClick={() => trackStoreClick({ slug, placement })}
      onAuxClick={(e) => e.button === 1 && trackStoreClick({ slug, placement })}
    >
      {label}
      <span className={styles.arrow} aria-hidden="true">→</span>
    </a>
  );
}
