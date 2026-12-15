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

  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <>
    <header className={styles.masthead}>
      <p className={styles.dateline}>{today}</p>
      <Link to="/" className={styles.wordmark}>The Buying Times</Link>
      <p className={styles.tagline}>
        Real opinions, helpful guides, and researched picks. We keep it simple so you can buy with confidence.
      </p>
    </header>
    <nav className={styles.nav} aria-label="Sections">
      <div className={styles.navGroup}>

        <ul className={styles.links}>
          {isMobile ? (
            <li>
              <Link to="/reviews" onClick={handleLinkClick}>Reviews</Link>
            </li>
          ) : (
            <li
              className={styles.dropdown}
              onMouseEnter={handleMenuEnter}
              onMouseLeave={handleMenuLeave}
            >
              <Link to="/reviews" className={styles.dropdownTrigger} onClick={handleLinkClick}>
                Reviews
              </Link>
              {showMenu && (
                <div className={styles.megaMenu}>
                  <div className={styles.menuColumn}>
                    <h4>Tech</h4>
                    <ul>
                      <li><Link to="/reviews/tech/headphones" onClick={handleLinkClick}>Headphones</Link></li>
                      <li><Link to="/reviews/tech/mice" onClick={handleLinkClick}>Mice</Link></li>
                      <li><Link to="/reviews/tech/keyboards" onClick={handleLinkClick}>Keyboards</Link></li>
                      <li><Link to="/reviews/tech/monitors" onClick={handleLinkClick}>Monitors</Link></li>
                      <li><Link to="/reviews/tech/speakers" onClick={handleLinkClick}>Speakers</Link></li>
                      <li><Link to="/reviews/tech/laptops" onClick={handleLinkClick}>Laptops</Link></li>
                    </ul>
                  </div>
                  <div className={styles.menuColumn}>
                    <h4>Home</h4>
                    <ul>
                      <li><Link to="/reviews/home/backpacks" onClick={handleLinkClick}>Backpacks</Link></li>
                      <li><Link to="/reviews/home/printers" onClick={handleLinkClick}>Printers</Link></li>
                    </ul>
                    <h4>Kitchen</h4>
                    <ul>
                      <li><Link to="/reviews/kitchen/blenders" onClick={handleLinkClick}>Blenders</Link></li>
                      <li><Link to="/reviews/kitchen/air-fryers" onClick={handleLinkClick}>Air Fryers</Link></li>
                    </ul>
                    <h4>Entertainment</h4>
                    <ul>
                      <li><Link to="/reviews/entertainment/TVs" onClick={handleLinkClick}>TVs</Link></li>
                    </ul>
                  </div>
                </div>
              )}
            </li>
          )}

          <li><Link to="/blog" onClick={handleLinkClick}>Blog</Link></li>
          <li><Link to="/guides" onClick={handleLinkClick}>Guides</Link></li>
          <li><Link to="/contact" onClick={handleLinkClick}>Contact</Link></li>
          <li><Link to="/about" onClick={handleLinkClick}>About</Link></li>
        </ul>
      </div>
    </nav>
    </>
  );
}

export default NavBar;