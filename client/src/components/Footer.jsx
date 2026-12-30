import { Link } from 'react-router-dom';
import Logo from './Logo';
import { TAGLINE, AFFILIATE_DISCLOSURE, SOCIALS } from '../lib/site';
import styles from './Footer.module.css';

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.brand}>
          <Logo size={24} />
          <p className={styles.tagline}>{TAGLINE}</p>
          <p className={styles.socials}>
            {SOCIALS.map((s) => (
              <a key={s.name} href={s.url} target="_blank" rel="noopener noreferrer me">{s.name}</a>
            ))}
          </p>
        </div>
        <nav aria-label="Footer" className={styles.links}>
          <Link to="/reviews">All verdicts</Link>
          <Link to="/compare">Compare</Link>
          <Link to="/guides">Best picks</Link>
          <Link to="/how-we-make-verdicts">How we make verdicts</Link>
          <Link to="/about">About</Link>
          <Link to="/contact">Contact</Link>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/disclosure">Affiliate disclosure</Link>
        </nav>
      </div>
      <div className={styles.inner}>
        <p className={styles.small}>{AFFILIATE_DISCLOSURE}</p>
        {/* The year in the prerendered page can be last year's. */}
        <p className={styles.small} suppressHydrationWarning>&copy; {new Date().getFullYear()} Buying Verdict</p>
      </div>
    </footer>
  );
}
