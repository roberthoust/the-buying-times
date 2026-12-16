import { Link } from 'react-router-dom';
import Seo from '../components/Seo';

// Old review URLs: the page is hidden while it is rebuilt with sources.
export default function LegacyReview({ title, slug }) {
  return (
    <div className="page reading" style={{ padding: '3rem 1.25rem' }}>
      <Seo title={title} path={`/reviews/${slug}`} noindex />
      <p className="eyebrow">Being rebuilt</p>
      <h1>{title}</h1>
      <p>
        We are rebuilding this review as a sourced verdict that summarizes expert reviews and owner opinions, with every
        source linked. It will be back once an editor has checked it.
      </p>
      <p><Link to="/reviews">See the latest verdicts</Link></p>
    </div>
  );
}
