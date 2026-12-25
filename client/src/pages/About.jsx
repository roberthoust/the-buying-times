import { Link } from 'react-router-dom';
import Seo from '../components/Seo';
import styles from './Prose.module.css';

export default function About() {
  return (
    <article className={`page reading ${styles.prose}`}>
      <Seo
        title="About"
        description="Buying Verdict sums up what expert reviewers and real owners say about a product, with every source linked."
        path="/about"
      />
      <p className="eyebrow">About</p>
      <h1>About Buying Verdict</h1>
      <p className={styles.lead}>Every review, one verdict.</p>
      <p>
        Buying a product usually means reading a dozen reviews and a hundred owner comments. Buying Verdict does that
        reading for you: it brings together what professional reviewers and real owners say, shows where they agree and
        where they do not, and links every source so you can check.
      </p>
      <p>
        Verdicts are written with AI from the listed sources, checked against them automatically, and approved by an editor
        before they go live. When our editor
        owns a product, the page includes their first-hand notes, clearly labeled. We do not pretend to have tested anything
        we have not.
      </p>
      <p>
        Read <Link to="/how-we-make-verdicts">how we make verdicts</Link> for the full method and the score formula, or{' '}
        <Link to="/contact">contact us</Link> with feedback.
      </p>
    </article>
  );
}
