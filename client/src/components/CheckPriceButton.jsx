import { amazonLink } from '../lib/site';
import styles from './CheckPriceButton.module.css';

export default function CheckPriceButton({ amazon, small = false }) {
  const href = amazonLink(amazon);
  if (!href) return null;
  return (
    <a className={`${styles.button} ${small ? styles.small : ''}`} href={href} target="_blank" rel="sponsored nofollow noopener">
      Check price on Amazon
    </a>
  );
}
