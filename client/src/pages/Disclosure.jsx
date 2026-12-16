import { Link } from 'react-router-dom';
import Seo from '../components/Seo';
import styles from './Prose.module.css';

export default function Disclosure() {
  return (
    <article className={`page reading ${styles.prose}`}>
      <Seo title="Affiliate disclosure" description="How Buying Verdict makes money, and why it never changes a verdict." path="/disclosure" />
      <p className="eyebrow">Legal</p>
      <h1>Affiliate disclosure</h1>
      <p className="muted">Last updated December 16, 2026</p>

      <p className={styles.lead}>
        Buying Verdict earns money in one way: when you buy something on Amazon after clicking one of our &ldquo;Check
        price&rdquo; buttons, Amazon pays us a small commission. The price you pay is the same.
      </p>

      <p>
        Buying Verdict is a participant in the Amazon Services LLC Associates Program, an affiliate advertising program
        designed to provide a means for sites to earn advertising fees by advertising and linking to Amazon.com. As an
        Amazon Associate, we earn from qualifying purchases.
      </p>

      <h2>Why it doesn&apos;t change a verdict</h2>
      <ul>
        <li>The score is calculated by code from the cited expert reviews and owner opinions, using the formula on <Link to="/how-we-make-verdicts">how we make verdicts</Link>. Commission rates aren&apos;t part of it.</li>
        <li>Any product can get a &ldquo;Skip&rdquo; verdict, and owner complaints are always shown, even when that costs us sales.</li>
        <li>No brand pays us, sends us products for coverage, or sees a verdict before it&apos;s published.</li>
      </ul>

      <h2>Where you&apos;ll see it</h2>
      <p>
        Every page with a buy link shows a short version of this notice near the button, and Amazon links are marked as
        sponsored for search engines. Questions go to <a href="mailto:hello@buyingverdict.com">hello@buyingverdict.com</a>.
      </p>
    </article>
  );
}
