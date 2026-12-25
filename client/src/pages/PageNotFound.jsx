import { Link } from 'react-router-dom';
import Seo from '../components/Seo';

export default function PageNotFound() {
  return (
    <div className="page reading" style={{ padding: '4rem 1.25rem' }}>
      <Seo title="Page not found" path={null} noindex />
      <p className="eyebrow">404</p>
      <h1>We could not find that page</h1>
      <p>The page may have moved, or the link may be wrong.</p>
      <p><Link to="/">Go to the homepage</Link> or <Link to="/reviews">browse all verdicts</Link>.</p>
    </div>
  );
}
