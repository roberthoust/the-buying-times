import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import styles from './NavBar.module.css';

function NavBar() {
  const [showMenu, setShowMenu] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const updateSize = () => setIsMobile(window.innerWidth <= 768);
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const handleMenuEnter = () => !isMobile && setShowMenu(true);
  const handleMenuLeave = () => !isMobile && setShowMenu(false);
  const handleLinkClick = () => setShowMenu(false);

  return (
    <nav className={styles.nav}>
      <div className={styles.navGroup}>
        <div className={styles.logo}>
          <Link to="/">Buying Times</Link>
        </div>

        <ul className={styles.links}>
          {isMobile ? (
            <li>
              <Link to="/products" onClick={handleLinkClick}>Products</Link>
            </li>
          ) : (
            <li
              className={styles.dropdown}
              onMouseEnter={handleMenuEnter}
              onMouseLeave={handleMenuLeave}
            >
              <Link to="/products" className={styles.dropdownTrigger} onClick={handleLinkClick}>
                Products
              </Link>
              {showMenu && (
                <div className={styles.megaMenu}>
                  <div className={styles.menuColumn}>
                    <h4>Tech</h4>
                    <ul>
                      <li><Link to="/products/tech/headphones" onClick={handleLinkClick}>Headphones</Link></li>
                      <li><Link to="/products/tech/mice" onClick={handleLinkClick}>Mice</Link></li>
                      <li><Link to="/products/tech/keyboards" onClick={handleLinkClick}>Keyboards</Link></li>
                      <li><Link to="/products/tech/monitors" onClick={handleLinkClick}>Monitors</Link></li>
                      <li><Link to="/products/tech/speakers" onClick={handleLinkClick}>Speakers</Link></li>
                      <li><Link to="/products/tech/laptops" onClick={handleLinkClick}>Laptops</Link></li>
                    </ul>
                  </div>
                  <div className={styles.menuColumn}>
                    <h4>Home</h4>
                    <ul>
                      <li><Link to="/products/home/backpacks" onClick={handleLinkClick}>Backpacks</Link></li>
                      <li><Link to="/products/home/printers" onClick={handleLinkClick}>Printers</Link></li>
                    </ul>
                    <h4>Kitchen</h4>
                    <ul>
                      <li><Link to="/products/kitchen/blenders" onClick={handleLinkClick}>Blenders</Link></li>
                      <li><Link to="/products/kitchen/air-fryers" onClick={handleLinkClick}>Air Fryers</Link></li>
                    </ul>
                    <h4>Entertainment</h4>
                    <ul>
                      <li><Link to="/products/entertainment/tv" onClick={handleLinkClick}>TVs</Link></li>
                    </ul>
                  </div>
                </div>
              )}
            </li>
          )}

          <li><Link to="/guides" onClick={handleLinkClick}>Guides</Link></li>
          <li><Link to="/blog" onClick={handleLinkClick}>Blog</Link></li>
          <li><Link to="/contact" onClick={handleLinkClick}>Contact</Link></li>
          <li><Link to="/about" onClick={handleLinkClick}>About</Link></li>
        </ul>
      </div>
    </nav>
  );
}

export default NavBar;