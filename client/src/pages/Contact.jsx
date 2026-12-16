import styles from './Contact.module.css';
import { useState } from 'react';
import { Helmet } from 'react-helmet-async';

function Contact() {
  const [openedAt] = useState(() => Date.now());
  const [status, setStatus] = useState('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    const form = e.target;
    const formData = new FormData(form);
    setStatus('sending');

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.get('name'),
          email: formData.get('email'),
          message: formData.get('message'),
          website: formData.get('website'), // honeypot: real people leave it empty
          elapsedMs: Date.now() - openedAt,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && data.success) {
        setStatus('success');
        form.reset();
      } else {
        setErrorMessage(data.message || 'Something went wrong. Please try again.');
        setStatus('error');
      }
    } catch {
      setErrorMessage('Could not reach the server. Please try again.');
      setStatus('error');
    }
  };

  return (
    <div className={styles.container}>
      <Helmet>
        <title>Contact Us | Buying Verdict</title>
        <meta
          name="description"
          content="Get in touch with the team at Buying Verdict. Send feedback, ask questions, or suggest products for review."
        />
        <link rel="canonical" href="https://buyingverdict.com/contact" />

        {/* Open Graph */}
        <meta property="og:title" content="Contact Us | Buying Verdict" />
        <meta property="og:description" content="Send us feedback, questions, or product suggestions at Buying Verdict." />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://buyingverdict.com/contact" />
        <meta property="og:image" content="https://buyingverdict.com/images/og-default.png" />

        {/* Twitter Card */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Contact Us | Buying Verdict" />
        <meta name="twitter:description" content="Send us feedback, questions, or product suggestions at Buying Verdict." />
        <meta name="twitter:image" content="https://buyingverdict.com/images/og-default.png" />

        {/* JSON-LD Structured Data */}
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "ContactPage",
            "name": "Contact Us",
            "description": "Get in touch with the team at Buying Verdict. Send feedback, ask questions, or suggest products for review.",
            "url": "https://buyingverdict.com/contact",
            "publisher": {
              "@type": "Organization",
              "name": "Buying Verdict",
              "url": "https://buyingverdict.com",
              "logo": {
                "@type": "ImageObject",
                "url": "https://buyingverdict.com/web-app-manifest-512x512.png"
              }
            }
          })}
        </script>
      </Helmet>

      <h2>Contact Us</h2>
      <p className={styles.description}>
        Got a question, suggestion, or product you'd like us to review? We'd love to hear from you.
      </p>

      <form className={styles.form} onSubmit={handleSubmit}>
        <input type="text" name="name" placeholder="Your Name" maxLength={100} required />
        <input type="email" name="email" placeholder="Your Email" required />
        <textarea name="message" placeholder="Your Message" maxLength={5000} required />
        {/* Hidden from people; bots that fill every field get caught. */}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className={styles.honeypot} />
        <button type="submit" disabled={status === 'sending'}>
          {status === 'sending' ? 'Sending...' : 'Send Message'}
        </button>
      </form>

      {status === 'success' && (
        <p className={styles.success}>Thanks! Your message was sent.</p>
      )}
      {status === 'error' && <p className={styles.error}>{errorMessage}</p>}
    </div>
  );
}

export default Contact;