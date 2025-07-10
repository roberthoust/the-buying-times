import styles from './NewsletterSignup.module.css';
// import { useState } from 'react';

function NewsletterSignup() {
  // const [email, setEmail] = useState('');
  // const [status, setStatus] = useState(null);

  // const handleSubmit = async (e) => {
  //   e.preventDefault();
  //   setStatus(null);

  //   if (!email.trim()) {
  //     setStatus('error');
  //     return;
  //   }

  //   setStatus('loading');

  //   try {
  //     const res = await fetch('http://localhost:4000/api/subscribe', {
  //       method: 'POST',
  //       headers: { 'Content-Type': 'application/json' },
  //       body: JSON.stringify({ email }),
  //     });

  //     const data = await res.json();

  //     if (res.ok && data.success) {
  //       setStatus('success');
  //       setEmail('');
  //     } else {
  //       setStatus('error');
  //     }
  //   } catch (err) {
  //     console.error('Subscription error:', err);
  //     setStatus('error');
  //   }
  // };

  return (
    <div className={styles.signupBox}>
      <div className={styles.centeredContent}>
        <h3 className={styles.title}>Newsletter Coming Soon</h3>
        <p className={styles.description}>
          You’ll soon be able to get honest reviews, curated buying guides, and product picks straight to your inbox.
        </p>

        {/* <form onSubmit={handleSubmit} className={styles.form}>
          <input
            type="email"
            placeholder="Enter your email"
            className={styles.input}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <button type="submit" className={styles.button} disabled={status === 'loading'}>
            {status === 'loading' ? 'Subscribing...' : 'Subscribe'}
          </button>
        </form>

        {status === 'success' && <p className={styles.success}>Thanks for subscribing!</p>}
        {status === 'error' && <p className={styles.error}>Something went wrong. Try again.</p>} */}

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