import styles from './Contact.module.css';

function Contact() {
  return (
    <div className={styles.container}>
      <h1 className={styles.title}>Get in Touch</h1>
      <p className={styles.intro}>
        Whether you're a brand interested in affiliate opportunities, a reader with product questions,
        or someone with suggestions for this site — I'm happy to hear from you.
      </p>

      <form className={styles.form} onSubmit={(e) => e.preventDefault()}>
        <div className={styles.formGroup}>
          <label htmlFor="name">Name</label>
          <input type="text" id="name" placeholder="Your name" required />
        </div>

        <div className={styles.formGroup}>
          <label htmlFor="email">Email</label>
          <input type="email" id="email" placeholder="you@example.com" required />
        </div>

        <div className={styles.formGroup}>
          <label htmlFor="message">Message</label>
          <textarea id="message" placeholder="How can I help you?" rows="6" required />
        </div>

        <button type="submit" className={styles.submitButton}>Send Message</button>
      </form>

      <p className={styles.note}>
        This form is currently under development. Submissions will soon be routed directly to my inbox.
      </p>
    </div>
  );
}

export default Contact;