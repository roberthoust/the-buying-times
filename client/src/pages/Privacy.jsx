import { Helmet } from 'react-helmet-async';
import styles from './Privacy.module.css';

function Privacy() {
  return (
    <div className={styles.container}>
      <Helmet>
        <title>Privacy Policy | Buying Verdict</title>
        <meta
          name="description"
          content="Read the privacy policy for Buying Verdict. Learn how we handle data, affiliate links, and your information responsibly."
        />
        <link rel="canonical" href="https://buyingverdict.com/privacy" />
      </Helmet>

      <h1 className={styles.title}>Privacy Policy</h1>

      <p className={styles.updated}>Last updated: December 2026</p>

      <section>
        <h2>1. Overview</h2>
        <p>
          Buying Verdict respects your privacy. This page explains what information we collect, how it’s used, and the choices you have.
        </p>
      </section>

      <section>
        <h2>2. Analytics & Tracking</h2>
        <p>
          We use cookies and third-party tools like Google Analytics to understand how visitors use the site. This helps us improve content and performance. You can disable cookies in your browser settings.
        </p>
      </section>

      <section>
        <h2>3. Affiliate Links</h2>
        <p>
          Buying Verdict is a participant in the Amazon Services LLC Associates Program. As an Amazon Associate, we earn from qualifying purchases made through our links, at no extra cost to you. Amazon may use cookies to track these purchases under its own privacy policy.
        </p>
      </section>

      <section>
        <h2>4. AI-assisted content</h2>
        <p>
          Our verdicts are drafted with AI from the expert and owner reviews listed on each page, then checked by an editor. We do not send visitor data to AI services.
        </p>
      </section>

      <section>
        <h2>5. Contact Forms</h2>
        <p>
          If you send us a message through our contact form, we collect your name and email solely to respond to your inquiry. We don’t sell or share this data with third parties.
        </p>
      </section>

      <section>
        <h2>6. Your Rights</h2>
        <p>
          You can request that we delete any personal information you’ve submitted via our contact form. Simply <a href="/contact">get in touch</a>.
        </p>
      </section>

      <section>
        <h2>7. Changes</h2>
        <p>
          We may update this policy from time to time. Any changes will be reflected on this page.
        </p>
      </section>
    </div>
  );
}

export default Privacy;