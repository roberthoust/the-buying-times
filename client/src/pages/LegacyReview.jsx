import { Link } from 'react-router-dom';
import Seo from '../components/Seo';

// Old review URLs: hidden while rebuilt with sources, or while the newer
// model that replaces this one is being reviewed.
export default function LegacyReview({ title, slug, replacing = null }) {
  return (
    <div className="page reading" style={{ padding: '3rem 1.25rem' }}>
      <Seo title={title} path={`/reviews/${slug}`} noindex />
      <p className="eyebrow">{replacing ? 'Being replaced' : 'Being rebuilt'}</p>
      <h1>{title}</h1>
      {replacing ? (
        <p>
          This model has been replaced by a newer one. We are writing a sourced verdict on the current model, which summarizes
          expert reviews and owner opinions, and this page will point to it once an editor has approved it.
        </p>
      ) : (
        <p>
          We are rebuilding this review as a sourced verdict that summarizes expert reviews and owner opinions, with every
          source linked. It will be back once an editor has approved it.
        </p>
      )}
      <p><Link to="/reviews">See the latest verdicts</Link></p>
    </div>
  );
}
