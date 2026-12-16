import { Link } from 'react-router-dom';
import { AFFILIATE_DISCLOSURE, TRANSPARENCY_NOTE } from '../lib/site';
import styles from './Notices.module.css';

export function AffiliateDisclosure() {
  return <p className={styles.affiliate}>{AFFILIATE_DISCLOSURE}</p>;
}

export function TransparencyNote() {
  return (
    <aside className={styles.transparency} aria-label="How this verdict was made">
      <p>
        <strong>How this page was made.</strong> {TRANSPARENCY_NOTE}{' '}
        <Link to="/how-we-make-verdicts">How we make verdicts</Link>
      </p>
    </aside>
  );
}
