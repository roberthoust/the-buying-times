// ========== Environment Setup ==========
require('dotenv').config();

// ========== Core Dependencies ==========
const express = require('express');
const axios = require('axios');
const bodyParser = require('body-parser');
const cors = require('cors');
const nodemailer = require('nodemailer');

// ========== Express App Setup ==========
const app = express();
const PORT = process.env.PORT || 4000;

const ORIGIN = process.env.CLIENT_ORIGIN || '*';
app.use(cors({ origin: ORIGIN }));
app.use(bodyParser.json());

app.get('/', (_req, res) => res.send('ok'));

// ========== reCAPTCHA Secret ==========
const RECAPTCHA_SECRET = process.env.RECAPTCHA_SECRET;

// ========== Nodemailer Setup ==========
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

// ✅ reCAPTCHA verification endpoint
app.post('/api/verify-captcha', async (req, res) => {
  const token = req.body.token;

  if (!token) {
    return res.status(400).json({ success: false, message: 'Missing token' });
  }

  try {
    const params = new URLSearchParams();
    params.append('secret', RECAPTCHA_SECRET);
    params.append('response', token);

    const { data } = await axios.post(
      'https://www.google.com/recaptcha/api/siteverify',
      params,
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
    );

    if (data.success) {
      return res.json({ success: true });
    }
    return res.status(403).json({ success: false, message: 'Failed captcha verification' });
  } catch (err) {
    console.error('Captcha error:', err);
    res.status(500).json({ success: false, message: 'Verification error' });
  }
});

// ========== Contact Form Handler ==========
app.post('/api/send-email', async (req, res) => {
  const { name, email, message } = req.body;

  if (!name || !email || !message) {
    return res.status(400).json({ success: false, message: 'Missing required fields' });
  }

  try {
    // Forward to Formspree
    await axios.post('https://formspree.io/f/movwzobj', { name, email, message }, {
      headers: { Accept: 'application/json' }
    });

    res.json({ success: true });

    // Optional: Send to yourself via Nodemailer (non-blocking)
    transporter.sendMail({
      from: `"${name}" <${email}>`,
      to: 'robertallenhoust@gmail.com',
      subject: `The Buying Times: Contact Form - ${name}`,
      text: `From: ${name} <${email}>\n\n${message}`
    }).catch(err => {
      console.error('Nodemailer send error:', err);
    });

  } catch (error) {
    console.error('Formspree error:', error.response?.data || error.message);
    res.status(500).json({ success: false, message: 'Formspree submission failed' });
  }
});

// ========== Start Server ==========
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});