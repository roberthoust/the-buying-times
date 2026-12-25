import { Link } from 'react-router-dom';
import Seo from '../components/Seo';
import styles from './Prose.module.css';

export default function Terms() {
  return (
    <article className={`page reading ${styles.prose}`}>
      <Seo title="Terms of use" description="The terms for using Buying Verdict: what the verdicts are, what they aren't, and who owns the content." path="/terms" />
      <p className="eyebrow">Legal</p>
      <h1>Terms of use</h1>
      <p className="muted">Last updated December 25, 2026</p>

      <p className={styles.lead}>By using buyingverdict.com you agree to these terms. They&apos;re short and in plain English.</p>

      <h2>What the verdicts are</h2>
      <p>
        Each verdict summarizes what published expert reviews and product owners say, with every source linked. Verdicts
        are written with AI, checked automatically and approved by an editor, as explained in <Link to="/how-we-make-verdicts">how we make verdicts</Link>.
        They are opinions and summaries to help you decide, not guarantees. Products change, prices change, and sources can
        be wrong, so check the details that matter to you before you buy.
      </p>

      <h2>Prices and buying</h2>
      <p>
        We don&apos;t sell anything. &ldquo;Check price&rdquo; buttons take you to Amazon, where Amazon&apos;s terms apply to
        your purchase, and we may earn a commission (see the <Link to="/disclosure">affiliate disclosure</Link>). We don&apos;t
        show prices, because they change too often to be accurate.
      </p>

      <h2>Our content</h2>
      <p>
        The text, scores, design and code of this site belong to Buying Verdict. You&apos;re welcome to link to any page
        and quote a sentence or two with a link back. Please don&apos;t copy whole verdicts, republish them, or scrape the
        site. Quotes and summaries of other publications belong to their owners and are credited on each page. Product
        photos belong to their makers.
      </p>

      <h2>Links to other sites</h2>
      <p>We link to reviews, videos and stores we don&apos;t control, and aren&apos;t responsible for what they say or do.</p>

      <h2>No warranty</h2>
      <p>
        The site is provided &ldquo;as is&rdquo;. As far as the law allows, Buying Verdict isn&apos;t liable for losses
        from using it or from a purchase you make based on it.
      </p>

      <h2>Changes and contact</h2>
      <p>
        We may update these terms and will change the date at the top when we do. Questions go to{' '}
        <a href="mailto:hello@buyingverdict.com">hello@buyingverdict.com</a>. Your privacy is covered by the{' '}
        <Link to="/privacy">privacy policy</Link>.
      </p>
    </article>
  );
}
