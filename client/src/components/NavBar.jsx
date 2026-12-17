import { NavLink, Link } from 'react-router-dom';
import Logo from './Logo';
import SearchBox from './SearchBox';
import styles from './NavBar.module.css';

const links = [
  { to: '/reviews', label: 'Verdicts' },
  { to: '/guides', label: 'Best picks' },
  { to: '/compare', label: 'Compare' },
  { to: '/how-we-make-verdicts', label: 'How it works' },
  { to: '/about', label: 'About' },
];

export default function NavBar() {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link to="/" className={styles.brand} aria-label="Buying Verdict home">
          <Logo />
        </Link>
        <div className={styles.right}>
          <nav aria-label="Main">
            <ul className={styles.links}>
              {links.map((l) => (
                <li key={l.to}>
                  <NavLink to={l.to} className={({ isActive }) => (isActive ? styles.active : undefined)}>
                    {l.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <SearchBox clearOnGo />
        </div>
      </div>
    </header>
  );
}
