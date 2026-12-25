import { Link } from 'react-router-dom';
import Seo from '../components/Seo';
import styles from './Prose.module.css';


export default function Privacy() {
  return (
    <article className={`page reading ${styles.prose}`}>
      <Seo title="Privacy policy" description="What Buying Verdict collects, why, who else sees it, and how to ask us to delete it." path="/privacy" />
      <p className="eyebrow">Legal</p>
      <h1>Privacy policy</h1>
      <p className="muted">Last updated December 25, 2026</p>

      <p className={styles.lead}>
        Buying Verdict is a product review site. You don&apos;t need an account to use it, we don&apos;t sell personal
        data, and we don&apos;t show ads. This page lists everything the site collects and why.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Visit statistics (Google Analytics).</strong> Which pages are viewed, roughly where visitors come from
          (country and city level), device and browser type, and which &ldquo;Check price&rdquo; buttons are clicked.
          Google Analytics sets cookies to tell one visit from the next. We use these numbers only to see which pages help
          people. Google&apos;s own use is covered by its{' '}
          <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">privacy policy</a>.
        </li>
        <li>
          <strong>Contact form messages.</strong> Your name, email address and message, sent to our inbox so we can reply.
          They aren&apos;t stored on the site itself, and we never add you to a mailing list.
        </li>
        <li>
          <strong>Server logs.</strong> Our host, Vercel, records basic request details such as your IP address, browser
          and the page requested, to run and protect the site. To stop spam, the contact form counts messages per IP
          address for 10 minutes and then forgets them.
        </li>
        <li>
          <strong>Fonts and images.</strong> The site&apos;s fonts come from Google Fonts, and some owner-video thumbnails
          come from YouTube, so your browser contacts those services when a page loads.
        </li>
      </ul>
      <p>
        The editor sign-in at <code>/admin</code> sets one cookie that keeps the editor signed in. Visitors never get
        it.
      </p>

      <h2>Amazon links</h2>
      <p>
        Buying Verdict is a participant in the Amazon Services LLC Associates Program, an affiliate advertising program
        designed to provide a means for sites to earn advertising fees by advertising and linking to Amazon.com. When you
        click a &ldquo;Check price&rdquo; button you go to Amazon, which may set its own cookies to credit the purchase
        to us, under{' '}
        <a href="https://www.amazon.com/gp/help/customer/display.html?nodeId=GX7NJQ4ZB8MHFRNJ" target="_blank" rel="noopener noreferrer">Amazon&apos;s privacy notice</a>.
        We never see who you are or what you buy, only total sales. See our <Link to="/disclosure">affiliate disclosure</Link>.
      </p>

      <h2>AI</h2>
      <p>
        Verdicts are drafted with AI from published reviews and owner opinions, then checked automatically and approved by an editor. No visitor
        data is ever sent to an AI service.
      </p>

      <h2>Your choices</h2>
      <ul>
        <li>Block or delete cookies in your browser settings, or install Google&apos;s <a href="https://tools.google.com/dlpage/gaoptout" target="_blank" rel="noopener noreferrer">Analytics opt-out add-on</a>. The site works the same without them.</li>
        <li>Ask us to delete your contact form messages, or ask what we hold about you, by emailing <a href="mailto:hello@buyingverdict.com">hello@buyingverdict.com</a>. We reply within 30 days.</li>
      </ul>

      <h2>Children</h2>
      <p>The site is meant for adults and doesn&apos;t knowingly collect information from children under 13.</p>

      <h2>Changes</h2>
      <p>If this policy changes, we update this page and the date at the top.</p>
    </article>
  );
}
