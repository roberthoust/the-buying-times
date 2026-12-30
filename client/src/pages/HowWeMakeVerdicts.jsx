import { Link } from 'react-router-dom';
import Seo from '../components/Seo';
import { MIN_EXPERTS, MIN_OWNER_OPINIONS, WEIGHTS, FAILURE_SHARE_PER_POINT, SOLID_EVIDENCE, HIGH_CONFIDENCE_OWNERS } from '../lib/score';
import { TRANSPARENCY_NOTE, AFFILIATE_DISCLOSURE } from '../lib/site';
import styles from './Prose.module.css';

export default function HowWeMakeVerdicts() {
  return (
    <article className={`page reading ${styles.prose}`}>
      <Seo
        title="How we make verdicts"
        description="How Buying Verdict turns expert reviews and owner opinions into one sourced verdict, including the score formula and our honesty rules."
        path="/how-we-make-verdicts"
      />
      <p className="eyebrow">Our method</p>
      <h1>How we make verdicts</h1>
      <p className={styles.lead}>
        A verdict sums up what expert reviewers and real owners say about one product. We do not test products ourselves
        unless an editor owns one and says so on the page.
      </p>

      <h2>The steps</h2>
      <ol>
        <li><strong>Research.</strong> We collect expert reviews from a saved list of trusted review sites, and owner opinions from sources whose rules allow it, such as YouTube owner videos and comments. When a video has many comments, we read a random mix of them, not just the most popular ones. We check each site&apos;s robots.txt and terms first, and we never scrape Amazon.</li>
        <li><strong>Analysis.</strong> Each source is turned into structured notes: pros, cons, scores and reported problems. Conflicting claims are flagged.</li>
        <li><strong>Writing.</strong> AI writes the page from those notes only. Every claim links to the source it came from.</li>
        <li><strong>Fact-check.</strong> A separate AI check compares the draft&apos;s claims with the notes from its sources. Claims it can&apos;t support are corrected, removed or flagged.</li>
        <li><strong>Approval.</strong> Nothing publishes automatically. An editor approves or rejects every verdict.</li>
      </ol>

      <h2 id="score">The score</h2>
      <p>Each verdict gets a score from 0 to 10, calculated by code from the cited sources, not chosen by the AI:</p>
      <pre className={styles.formula}>score = {WEIGHTS.experts} × Experts + {WEIGHTS.owners} × Owners + {WEIGHTS.reliability} × Reliability</pre>
      <ul>
        <li><strong>Experts</strong>: the average expert score on a 0 to 10 scale. When a review publishes a score we convert it (4.5 out of 5 becomes 9.0). When it does not, AI reads its conclusion and we convert that: highly recommends = 9, recommends = 8, recommends with reservations = 7, mixed = 6, does not recommend = 3. Each verdict page shows which method was used for each review.</li>
        <li><strong>Owners</strong>: the share of owner opinions that are positive, divided by 10 (80% positive becomes 8.0). A mixed opinion counts as half a positive one.</li>
        <li><strong>Reliability</strong>: 10, minus 1 point for every {FAILURE_SHARE_PER_POINT}% of owners who say their own unit broke or needed repair. Parts that wear out count half. We use the share of owners, so a popular product isn&apos;t marked down for having more of them.</li>
      </ul>
      <p>
        <strong>Buy</strong> is 8.0 or higher, <strong>Consider</strong> is 6.0 to 7.9, and <strong>Skip</strong> is below 6.0.
      </p>
      <p>
        You will see few Skips here. So far we have mostly covered popular products that experts already rate well, and a weak product
        in that group usually lands in Consider.
      </p>
      <p>
        <strong>A product with a US safety recall is never a Buy</strong>, and its page shows the recall.
      </p>
      <p>
        Every verdict also shows how sure we are. <strong>Medium confidence</strong> means at least {SOLID_EVIDENCE.experts} expert reviews from {SOLID_EVIDENCE.publishers} or more
        publishers, and {SOLID_EVIDENCE.owners} owner opinions. <strong>High</strong> means that plus at least {HIGH_CONFIDENCE_OWNERS} owner opinions. <strong>Low</strong> means
        less, and the page says what is thin.
      </p>
      <p>
        A verdict needs at least {MIN_EXPERTS} expert reviews and {MIN_OWNER_OPINIONS} owner opinions before we publish it.
        If the evidence covers two versions of a product, both count toward that minimum, and a note near the top of the page says so.
        If a correction later leaves one with fewer owner opinions, its score uses expert reviews only and the page says so. Star-rating counts from stores are
        shown for context but do not count as owner opinions.
      </p>

      <h2>Our honesty rules</h2>
      <ul>
        <li>We never claim to have tested or owned a product unless an editor did, and the page says so.</li>
        <li>No fake reviewer names, photos or personas.</li>
        <li>We summarize and analyze. We never copy review text; quotes are one short line per source, with credit.</li>
        <li>Every page lists every source, with the date we checked it.</li>
        <li>We publish a verdict only when it has enough evidence: at least {MIN_EXPERTS} expert reviews and {MIN_OWNER_OPINIONS} owner opinions.</li>
        <li>Every verdict page says: &ldquo;{TRANSPARENCY_NOTE}&rdquo;</li>
      </ul>

      <h2>How we make money</h2>
      <p>{AFFILIATE_DISCLOSURE} Brands cannot pay for a verdict or a better score.</p>

      <p><Link to="/reviews">See the latest verdicts</Link></p>
    </article>
  );
}
