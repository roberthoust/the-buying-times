import { Link, useNavigate, useParams } from 'react-router-dom';
import Seo from '../components/Seo';
import ScoreBadge, { VerdictLabel } from '../components/ScoreBadge';
import CheckPriceButton from '../components/CheckPriceButton';
import { AffiliateDisclosure } from '../components/Notices';
import { getAllVerdicts, getVerdict } from '../lib/verdicts';
import styles from './Compare.module.css';

// /compare and /compare/:pair where pair is "<slug-a>-vs-<slug-b>"
export default function Compare() {
  const { pair = '' } = useParams();
  const navigate = useNavigate();
  const all = getAllVerdicts();
  const [aSlug = '', bSlug = ''] = splitPair(pair);
  const a = getVerdict(aSlug);
  const b = getVerdict(bSlug);

  const choose = (which, slug) => {
    const next = which === 'a' ? [slug, bSlug] : [aSlug, slug];
    // Keep a single pick in the address too (/compare/a-vs-), so choosing the
    // first product doesn't reset the page before the second is chosen.
    navigate(next[0] || next[1] ? `/compare/${next[0]}-vs-${next[1]}` : '/compare');
  };

  const title = a && b ? `${a.productName} vs ${b.productName}` : 'Compare verdicts';
  const picked = [a, b].filter(Boolean);
  const specLabels = [...new Set(picked.flatMap((v) => v.specs.map((s) => s.label)))];

  return (
    <div className="page">
      <Seo
        title={title}
        description={a && b ? `${a.productName} vs ${b.productName}: scores, who each is best for, and specs side by side.` : 'Compare two product verdicts side by side.'}
        path={a && b ? `/compare/${aSlug}-vs-${bSlug}` : '/compare'}
      />
      <header className={styles.head}>
        <p className="eyebrow">Compare</p>
        <h1>{title}</h1>
        <div className={styles.pickers}>
          {['a', 'b'].map((which) => (
            <label key={which}>
              <span className="visually-hidden">{which === 'a' ? 'First product' : 'Second product'}</span>
              <select value={which === 'a' ? aSlug : bSlug} onChange={(e) => choose(which, e.target.value)}>
                <option value="">Choose a product</option>
                {all.map((v) => <option key={v.slug} value={v.slug}>{v.productName}</option>)}
              </select>
            </label>
          ))}
        </div>
      </header>

      {picked.length === 2 ? (
        <>
          <AffiliateDisclosure />
          <div className={styles.table} role="table" aria-label={title}>
            <div className={styles.row} role="row">
              <div role="rowheader" />
              {picked.map((v) => (
                <div key={v.slug} role="cell" className={styles.product}>
                  <img src={v.image} alt={v.imageAlt || v.productName} loading="lazy" width="200" height="150" />
                  <Link to={`/reviews/${v.slug}`}><strong>{v.productName}</strong></Link>
                </div>
              ))}
            </div>
            <Row label="Score">
              {picked.map((v) => (
                <div key={v.slug} className={styles.scoreCell}>
                  <ScoreBadge score={v.computed.score} label={v.computed.label} size="sm" />
                  <VerdictLabel label={v.computed.label} />
                </div>
              ))}
            </Row>
            <Row label="Verdict">{picked.map((v) => <p key={v.slug}>{v.verdict.summary}</p>)}</Row>
            <Row label="Best for">{picked.map((v) => <ul key={v.slug}>{v.verdict.bestFor.map((x) => <li key={x.text}>{x.text}</li>)}</ul>)}</Row>
            <Row label="Skip it if">{picked.map((v) => <ul key={v.slug}>{v.verdict.skipIf.map((x) => <li key={x.text}>{x.text}</li>)}</ul>)}</Row>
            <Row label="Evidence">
              {picked.map((v) => <p key={v.slug}>{v.computed.expertCount} expert reviews, {v.computed.ownerCount} owner {v.computed.ownerCount === 1 ? "opinion" : "opinions"}</p>)}
            </Row>
            {specLabels.map((label) => (
              <Row key={label} label={label}>
                {picked.map((v) => <p key={v.slug}>{v.specs.find((s) => s.label === label)?.value ?? '–'}</p>)}
              </Row>
            ))}
            <Row label="">{picked.map((v) => <div key={v.slug}><CheckPriceButton amazon={v.amazon} slug={v.slug} placement="compare" small /></div>)}</Row>
          </div>
          <p className="muted">Sources for every claim are on each product&apos;s verdict page.</p>
        </>
      ) : (
        <p className="muted">{picked.length === 1 ? 'Now pick a second product to compare it with.' : 'Pick two products to see their verdicts side by side. Comparisons work best within one category.'}</p>
      )}
    </div>
  );
}

// "<a>-vs-<b>", either side may be empty. Split on the last "-vs-" that
// leaves a known slug on the left, so a slug containing "-vs-" still works.
function splitPair(pair) {
  const parts = pair.split('-vs-');
  if (parts.length <= 2) return parts;
  for (let i = parts.length - 1; i > 0; i--) {
    const left = parts.slice(0, i).join('-vs-');
    if (getVerdict(left)) return [left, parts.slice(i).join('-vs-')];
  }
  return [parts[0], parts.slice(1).join('-vs-')];
}

function Row({ label, children }) {
  return (
    <div className={styles.row} role="row">
      <div role="rowheader" className={styles.label}>{label}</div>
      {children}
    </div>
  );
}
