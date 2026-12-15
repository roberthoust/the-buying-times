import styles from './Contact.module.css';
import { Helmet } from 'react-helmet-async';

function Contact() {
  const handleSilentEmail = (e) => {
    const formData = new FormData(e.target);
    const payload = {
      name: formData.get('name'),
      email: formData.get('email'),
      message: formData.get('message'),
    };

    // fire-and-forget background request
    fetch('https://your-backend-domain.com/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch((err) => {
      console.error('Silent email send failed', err);
    });
  };

  return (
    <div className={styles.container}>
      <Helmet>
        <title>Contact Us | Buying Times</title>
        <meta
          name="description"
          content="Get in touch with the team at Buying Times. Send feedback, ask questions, or suggest products for review."
        />
        <link rel="canonical" href="https://thebuyingtimes.vercel.app/contact" />

        {/* Open Graph */}
        <meta property="og:title" content="Contact Us | Buying Times" />
        <meta property="og:description" content="Send us feedback, questions, or product suggestions at Buying Times." />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://thebuyingtimes.vercel.app/contact" />
        <meta property="og:image" content="https://thebuyingtimes.vercel.app/images/logo_og_size.png" />

        {/* Twitter Card */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Contact Us | Buying Times" />
        <meta name="twitter:description" content="Send us feedback, questions, or product suggestions at Buying Times." />
        <meta name="twitter:image" content="https://thebuyingtimes.vercel.app/images/logo_og_size.png" />

        {/* JSON-LD Structured Data */}
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "ContactPage",
            "name": "Contact Us",
            "description": "Get in touch with the team at Buying Times. Send feedback, ask questions, or suggest products for review.",
            "url": "https://thebuyingtimes.vercel.app/contact",
            "publisher": {
              "@type": "Organization",
              "name": "Buying Times",
              "url": "https://thebuyingtimes.vercel.app",
              "logo": {
                "@type": "ImageObject",
                "url": "https://thebuyingtimes.vercel.app/images/logo.png"
              }
            }
          })}
        </script>
      </Helmet>

      <h2>Contact Us</h2>
      <p className={styles.description}>
        Got a question, suggestion, or product you'd like us to review? We'd love to hear from you.
      </p>

      <form
        action="https://formspree.io/f/movwzobj"
        method="POST"
        className={styles.form}
        onSubmit={handleSilentEmail}
      >
        <input type="text" name="name" placeholder="Your Name" required />
        <input type="email" name="email" placeholder="Your Email" required />
        <textarea name="message" placeholder="Your Message" required />
        <button type="submit">Send Message</button>
      </form>
    </div>
  );
}

export default Contact;