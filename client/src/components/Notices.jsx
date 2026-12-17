import { Link } from 'react-router-dom';
import { AFFILIATE_DISCLOSURE, TRANSPARENCY_NOTE } from '../lib/site';
import styles from './Notices.module.css';

export function AffiliateDisclosure() {
  return <p className={styles.affiliate}>{AFFILIATE_DISCLOSURE}</p>;
}

// `text` replaces the standard note on pages that aren't verdicts.
export function TransparencyNote({ text = TRANSPARENCY_NOTE }) {
  return (
    <aside className={styles.transparency} aria-label="How this page was made">
      <p>
        <strong>How this page was made.</strong> {text}{' '}
        <Link to="/how-we-make-verdicts">How we make verdicts</Link>
      </p>
    </aside>
  );
}
