import styles from './Footer.module.css';
import { Link } from 'react-router-dom';

function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.top}>
        <Link to="/" className={styles.wordmark}>The Buying Times</Link>
        <nav aria-label="Footer" className={styles.links}>
          <Link to="/about">About</Link>
          <Link to="/contact">Contact</Link>
          <Link to="/privacy">Privacy Policy</Link>
        </nav>
      </div>
      <p className={styles.disclaimer}>
        The Buying Times uses affiliate links and may earn a small commission from purchases at no extra cost to you.
      </p>
      <p className={styles.copy}>&copy; {new Date().getFullYear()} The Buying Times. All rights reserved.</p>
    </footer>
  );
}

export default Footer;
