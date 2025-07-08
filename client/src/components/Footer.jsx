import styles from './Footer.module.css';

function Footer() {
  return (
    <footer className={styles.footer}>
      &copy; {new Date().getFullYear()} Buying Times. All rights reserved.
    </footer>
  );
}

export default Footer;