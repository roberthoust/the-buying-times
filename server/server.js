require('dotenv').config();

const express = require('express');
const axios = require('axios');
const bodyParser = require('body-parser');
const cors = require('cors');
const nodemailer = require('nodemailer');

const app = express();
const PORT = 4000;

app.use(cors());
app.use(bodyParser.json());

// ✅ reCAPTCHA secret key
const RECAPTCHA_SECRET = process.env.RECAPTCHA_SECRET;

// ✅ Nodemailer setup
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
    const response = await axios.post(
      `https://www.google.com/recaptcha/api/siteverify?secret=${RECAPTCHA_SECRET}&response=${token}`
    );

    if (response.data.success) {
      res.json({ success: true });
    } else {
      res.status(403).json({ success: false, message: 'Failed captcha verification' });
    }
  } catch (err) {
    console.error('Captcha error:', err);
    res.status(500).json({ success: false, message: 'Verification error' });
  }
});

// ✅ Contact form submission handler
app.post('/api/send-email', async (req, res) => {
  const { name, email, message } = req.body;

  if (!name || !email || !message) {
    return res.status(400).json({ success: false, message: 'Missing required fields' });
  }

  // Submit to Formspree (wait for result)
  try {
    await axios.post('https://formspree.io/f/movwzobj', {
      name,
      email,
      message
    }, {
      headers: {
        Accept: 'application/json'
      }
    });

    // Respond to the user quickly
    res.json({ success: true });

    // ✅ Send email via Nodemailer (non-blocking)
    transporter.sendMail({
      from: `"${name}" <${email}>`,
      to: 'robertallenhoust@gmail.com',
      subject: `The Buying Times: Contact Form - ${name}`,
      text: `From: ${name} <${email}>\n\n${message}`
    }).catch(err => {
      console.error('Nodemailer send error (non-blocking):', err);
    });

  } catch (error) {
    console.error('Formspree error:', error.response?.data || error.message);
    res.status(500).json({ success: false, message: 'Formspree submission failed' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});