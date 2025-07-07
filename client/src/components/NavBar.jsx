import styles from './NavBar.module.css';
import { Link } from 'react-router-dom';

function NavBar() {
  return (
    <nav className={styles.nav}>
      <div className={styles.navGroup}>
        <div className={styles.logo}>
          <Link to="/">Buying Times</Link>
        </div>

        <ul className={styles.links}>
          {/* PRODUCTS MENU */}
          <li className={styles.dropdown}>
            <Link to="/products" className={styles.dropdownTrigger}>Products</Link>
            <div className={styles.megaMenu}>
              <div className={styles.menuColumn}>
                <h4>Tech</h4>
                <ul>
                  <li><Link to="/products/tech/headphones">Headphones</Link></li>
                  <li><Link to="/products/tech/mice">Mice</Link></li>
                  <li><Link to="/products/tech/keyboards">Keyboards</Link></li>
                  <li><Link to="/products/tech/monitors">Monitors</Link></li>
                  <li><Link to="/products/tech/speakers">Speakers</Link></li>
                  <li><Link to="/products/tech/laptops">Laptops</Link></li>
                </ul>
              </div>
              <div className={styles.menuColumn}>
                <h4>Home</h4>
                <ul>
                  <li><Link to="/products/home/backpacks">Backpacks</Link></li>
                  <li><Link to="/products/home/printers">Printers</Link></li>
                </ul>

                <h4>Kitchen</h4>
                <ul>
                  <li><Link to="/products/kitchen/blenders">Blenders</Link></li>
                  <li><Link to="/products/kitchen/air-fryers">Air Fryers</Link></li>
                </ul>

                <h4>Entertainment</h4>
                <ul>
                  <li><Link to="/products/entertainment/tv">TVs</Link></li>
                </ul>
              </div>
            </div>
          </li>

          {/* OTHER TOP-LEVEL NAV ITEMS */}
          <li><Link to="/guides">Guides</Link></li>
          <li><Link to="/blog">Blog</Link></li>
          <li><Link to="/contact">Contact</Link></li>
          <li><Link to="/about">About</Link></li>
        </ul>
      </div>
    </nav>
  );
}

export default NavBar;