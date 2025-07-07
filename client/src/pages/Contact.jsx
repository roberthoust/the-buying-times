import { useEffect, useState } from 'react';
import styles from './Contact.module.css';

function Contact() {
  const [status, setStatus] = useState('idle');
  const [captchaToken, setCaptchaToken] = useState('');

  useEffect(() => {
    window.recaptchaCallback = (token) => {
      setCaptchaToken(token);
    };

    if (!document.querySelector('#recaptcha-script')) {
      const script = document.createElement('script');
      script.src = 'https://www.google.com/recaptcha/api.js';
      script.async = true;
      script.defer = true;
      script.id = 'recaptcha-script';
      document.body.appendChild(script);
    }
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus('sending');

    const form = e.target;

    // Step 1: Verify reCAPTCHA
    try {
      const verifyRes = await fetch('https://thebuyingtimes-backend.onrender.com/api/verify-captcha', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: captchaToken }),
      });

      const verifyData = await verifyRes.json();

      if (!verifyData.success) {
        setStatus('error');
        alert("Captcha verification failed. Please try again.");
        return;
      }
    } catch (err) {
      console.error("Captcha verification error:", err);
      setStatus('error');
      alert("Error verifying captcha.");
      return;
    }

    // Step 2: Submit message to backend
    const data = {
      name: form.name.value,
      email: form.email.value,
      message: form.message.value,
    };

    try {
      const response = await fetch('https://thebuyingtimes-backend.onrender.com/api/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      if (response.ok) {
        setStatus('sent');
        form.reset();
        setCaptchaToken('');
        window.grecaptcha.reset();
      } else {
        setStatus('error');
      }
    } catch (err) {
      console.error("Email send error:", err);
      setStatus('error');
    }
  };

  return (
    <div className={styles.container}>
      <h2>Contact Us</h2>
      <form onSubmit={handleSubmit} className={styles.form}>
        <input type="text" name="name" placeholder="Your Name" required />
        <input type="email" name="email" placeholder="Your Email" required />
        <textarea name="message" placeholder="Your Message" required />

        <div
          className="g-recaptcha"
          data-sitekey="6Lcz1XorAAAAAJiObIVyzoG_OeswXsddiMOWrxJ6"
          data-callback="recaptchaCallback"
        ></div>

        <button type="submit" disabled={status === 'sending' || !captchaToken}>
          {status === 'sending' ? 'Sending...' : 'Send'}
        </button>
      </form>

      {status === 'sent' && <p className={styles.success}>✅ Message sent!</p>}
      {status === 'error' && <p className={styles.error}>❌ Something went wrong. Try again.</p>}
    </div>
  );
}

export default Contact;