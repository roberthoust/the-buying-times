import styles from './Newsletter.module.css';

function Newsletter() {
  return (
    <section className={styles.newsletter}>
      <h2>Stay in the loop</h2>
      <form>
        <input type="email" placeholder="you@example.com" />
        <button type="submit">Subscribe</button>
      </form>
    </section>
  );
}

export default Newsletter;