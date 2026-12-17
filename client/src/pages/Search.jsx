import { Link, useSearchParams } from 'react-router-dom';
import Seo from '../components/Seo';
import SearchBox from '../components/SearchBox';
import { searchSite } from '../lib/siteSearch';
import { TYPE_LABEL } from '../lib/search';
import styles from './Search.module.css';

// /search?q=...: every published page that matches. Not indexed by search engines.
export default function Search() {
  const [params] = useSearchParams();
  const q = (params.get('q') || '').trim();
  const results = q ? searchSite(q, 50) : [];
  return (
    <div className="page">
      <Seo title={q ? `Search: ${q}` : 'Search'} description="Search Buying Verdict's verdicts, comparisons, guides and problem pages." path="/search" noindex />
      <header className={styles.head}>
        <p className="eyebrow">Search</p>
        <h1>{q ? `Results for “${q}”` : 'Search the site'}</h1>
        <SearchBox key={q} initial={q} large autoFocus={!q} />
      </header>
      {q && (
        results.length ? (
          <ul className={styles.results}>
            {results.map((r) => (
              <li key={r.url}>
                <span className={styles.type}>{TYPE_LABEL[r.type]}</span>
                <Link to={r.url} className={styles.title}>{r.title}</Link>
                <span className="muted">{r.meta}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">
            Nothing matches “{q}” yet. Try a brand or product type, browse <Link to="/reviews">all verdicts</Link>, or use
            the <Link to="/finder">product finder</Link>.
          </p>
        )
      )}
    </div>
  );
}
