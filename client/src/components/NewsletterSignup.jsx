import styles from './NewsletterSignup.module.css';

function NewsletterSignup() {
  return (
    <div className={styles.signupBox}>
      <div className={styles.centeredContent}>
        <h3 className={styles.title}>Newsletter Coming Soon</h3>
        <p className={styles.description}>
          You’ll soon be able to get honest reviews, curated buying guides, and product picks straight to your inbox.
        </p>

        <ul className={styles.benefits}>
          <li>Exclusive product picks</li>
          <li>Monthly curated guides</li>
          <li>No spam, ever</li>
        </ul>
      </div>
    </div>
  );
}

export default NewsletterSignup;