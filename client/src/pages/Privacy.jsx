import { Helmet } from 'react-helmet-async';
import styles from './Privacy.module.css';

function Privacy() {
  return (
    <div className={styles.container}>
      <Helmet>
        <title>Privacy Policy | Buying Times</title>
        <meta
          name="description"
          content="Read the privacy policy for Buying Times. Learn how we handle data, affiliate links, and your information responsibly."
        />
        <link rel="canonical" href="https://thebuyingtimes.vercel.app/privacy" />
      </Helmet>

      <h1 className={styles.title}>Privacy Policy</h1>

      <p className={styles.updated}>Last updated: July 2025</p>

      <section>
        <h2>1. Overview</h2>
        <p>
          Buying Times respects your privacy. This page explains what information we collect, how it’s used, and the choices you have.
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
          Some links on this site are affiliate links (e.g., Amazon). If you click one and make a purchase, we may earn a small commission at no extra cost to you. This supports our work and helps keep our content free.
        </p>
      </section>

      <section>
        <h2>4. Contact Forms</h2>
        <p>
          If you send us a message through our contact form, we collect your name and email solely to respond to your inquiry. We don’t sell or share this data with third parties.
        </p>
      </section>

      <section>
        <h2>5. Your Rights</h2>
        <p>
          You can request that we delete any personal information you’ve submitted via our contact form. Simply <a href="/contact">get in touch</a>.
        </p>
      </section>

      <section>
        <h2>6. Changes</h2>
        <p>
          We may update this policy from time to time. Any changes will be reflected on this page.
        </p>
      </section>
    </div>
  );
}

export default Privacy;