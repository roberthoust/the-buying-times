import styles from './Contact.module.css';
import { Helmet } from 'react-helmet-async';

function Contact() {
  return (
    <div className={styles.container}>
      <Helmet>
        <title>Contact Us | Buying Times</title>
        <meta
          name="description"
          content="Get in touch with the team at Buying Times. Send feedback, ask questions, or suggest products for review."
        />
        <link rel="canonical" href="https://www.thebuyingtimes.com/contact" />
      </Helmet>

      <h2>Contact Us</h2>
      <p className={styles.description}>
        Got a question, suggestion, or product you'd like us to review? We'd love to hear from you.
      </p>

      <form
        action="https://formspree.io/f/movwzobj"
        method="POST"
        className={styles.form}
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