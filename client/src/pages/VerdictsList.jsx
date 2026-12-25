import { Link, useParams } from 'react-router-dom';
import Seo from '../components/Seo';
import VerdictCard from '../components/VerdictCard';
import { TypeUseLinks } from '../components/UseLinks';
import SearchBox from '../components/SearchBox';
import { AffiliateDisclosure } from '../components/Notices';
import { getAllVerdicts, getVerdictsIn } from '../lib/verdicts';
import { getBestGuide } from '../lib/best';
import { CATEGORIES, subcategoryName } from '../lib/site';
import PageNotFound from './PageNotFound';
import styles from './VerdictsList.module.css';

// Serves /reviews (all verdicts) and /category/:category(/:subcategory).
export default function VerdictsList() {
  const { category, subcategory } = useParams();
  const cat = category ? CATEGORIES[category] : null;
  if (category && !cat) return <PageNotFound />;
  const verdicts = category ? getVerdictsIn(category, subcategory) : getAllVerdicts();
  const listed = subcategory && cat.subcategories?.[subcategory];
  if (subcategory && !listed && !verdicts.length) return <PageNotFound />;
  const subName = subcategory ? subcategoryName(category, subcategory) : null;
  const heading = subName || cat?.name || 'All verdicts';
  const path = category ? `/category/${category}${subcategory ? `/${subcategory}` : ''}` : '/reviews';

  return (
    <div className="page">
      <Seo title={`${heading}: product verdicts`} description={`Verdicts for ${heading.toLowerCase()} built from expert reviews and owner opinions, with every source linked.`} path={path} noindex={!verdicts.length} />
      <header className={styles.head}>
        {cat && <p className="eyebrow"><Link to="/reviews">All verdicts</Link>{subName && <> / <Link to={`/category/${category}`}>{cat.name}</Link></>}</p>}
        <h1>{heading}</h1>
        {cat && (
          <div className={styles.chips}>
            {Object.entries(cat.subcategories).filter(([key]) => key === subcategory || getVerdictsIn(category, key).length).map(([key, name]) => (
              <Link key={key} to={`/category/${category}/${key}`} className={key === subcategory ? styles.chipActive : styles.chip}>{name}</Link>
            ))}
          </div>
        )}
        {!cat && (
          <div className={styles.search}>
            <SearchBox large />
          </div>
        )}
        {!cat && (
          <div className={styles.chips}>
            {Object.entries(CATEGORIES).map(([key, c]) => (
              <Link key={key} to={`/category/${key}`} className={styles.chip}>{c.name}</Link>
            ))}
          </div>
        )}
      </header>
      {subcategory && getBestGuide(subcategory) && (
        <p className={styles.bestLink}>Not sure which to get? See <Link to={`/best/${subcategory}`}>the best {subName.toLowerCase()}, ranked</Link>.</p>
      )}
      {subcategory && <TypeUseLinks type={subcategory} />}
      {verdicts.length ? (
        <>
        <AffiliateDisclosure />
        <div className={styles.grid}>{verdicts.map((v) => <VerdictCard key={v.slug} v={v} />)}</div>
        </>
      ) : (
        <p className="muted">No verdicts here yet. We publish one once there are enough expert reviews and owner opinions to build it from.</p>
      )}
    </div>
  );
}
