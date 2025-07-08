import styles from './Footer.module.css';
import { Link } from 'react-router-dom';

function Footer() {
  return (
    <footer className={styles.footer}>
      <p>&copy; {new Date().getFullYear()} Buying Times. All rights reserved.</p>
      
      <p className={styles.disclaimer}>
        Buying Times uses affiliate links and may earn a small commission from purchases at no extra cost to you. 
        <Link to="/privacy" className={styles.privacyLink}> Privacy Policy</Link>
      </p>
    </footer>
  );
}

export default Footer;