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

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

// ✅ Verify reCAPTCHA
app.post('/api/verify-captcha', async (req, res) => {
  const token = req.body.token;

  if (!token) {
    return res.status(400).json({ success: false, message: 'Missing token' });
  }

  try {
    const response = await axios.post(
      `https://www.google.com/recaptcha/api/siteverify?secret=${RECAPTCHA_SECRET}&response=${token}`
    );

    const data = response.data;

    if (data.success) {
      res.json({ success: true });
    } else {
      res.status(403).json({ success: false, message: 'Failed captcha verification' });
    }
  } catch (err) {
    console.error('Captcha error:', err);
    res.status(500).json({ success: false, message: 'Verification error' });
  }
});

// ✅ Send contact form email
app.post('/api/send-email', async (req, res) => {
  const { name, email, message } = req.body;

  if (!name || !email || !message) {
    return res.status(400).json({ success: false, message: 'Missing required fields' });
  }

  try {
    await transporter.sendMail({
      from: `"${name}" <${email}>`,
      to: 'robertallenhoust@gmail.com',  // ✅ recipient email
      subject: `The Buying Times: Contact From - ${name}`,
      text: `From: ${name} <${email}>\n\n${message}`
    });

    res.json({ success: true });
  } catch (error) {
    console.error('Email send error:', error);
    res.status(500).json({ success: false, message: 'Email failed to send' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});