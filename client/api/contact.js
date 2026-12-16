// Vercel serverless function: POST /api/contact
// Emails contact form submissions to the site owner through Gmail (Nodemailer).
//
// Environment variables (set in Vercel, or in client/.env for `vercel dev`):
//   EMAIL_USER  address that sends the email (e.g. hello@buyingverdict.com)
//   EMAIL_PASS  app password for that address
//   EMAIL_HOST  SMTP server, e.g. smtp.zoho.com (leave unset for Gmail)
//   EMAIL_PORT  SMTP port (default 465)
//   CONTACT_TO  Address that receives messages (defaults to EMAIL_USER)
import nodemailer from 'nodemailer';
import { clientIp, createRateLimiter } from '../pipeline/rateLimit.js';

const allow = createRateLimiter({ limit: 3, windowMs: 10 * 60 * 1000 }); // 3 messages per 10 minutes per IP

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  const { name, email, message, website, elapsedMs } = req.body || {};

  // Spam checks. Bots get a normal-looking success so they don't adapt.
  if (website || (typeof elapsedMs === 'number' && elapsedMs < 3000)) {
    return res.status(200).json({ success: true });
  }
  if (!allow(clientIp(req))) {
    return res.status(429).json({ success: false, message: 'Too many messages. Please try again in a few minutes.' });
  }

  const fields = [name, email, message].map((value) => (typeof value === 'string' ? value.trim() : ''));
  const [cleanName, cleanEmail, cleanMessage] = fields;

  if (!cleanName || !cleanEmail || !cleanMessage) {
    return res.status(400).json({ success: false, message: 'Name, email, and message are required.' });
  }
  if (!EMAIL_PATTERN.test(cleanEmail)) {
    return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
  }
  if (cleanName.length > 100 || cleanMessage.length > 5000) {
    return res.status(400).json({ success: false, message: 'Your message is too long.' });
  }

  const { EMAIL_USER, EMAIL_PASS, CONTACT_TO } = process.env;
  if (!EMAIL_USER || !EMAIL_PASS) {
    console.error('Contact form: EMAIL_USER or EMAIL_PASS is not set');
    return res.status(500).json({ success: false, message: 'Email is not configured.' });
  }

  // EMAIL_HOST picks the mail server, e.g. smtp.zoho.com for hello@buyingverdict.com.
  // Without it, Gmail is used.
  const { EMAIL_HOST, EMAIL_PORT } = process.env;
  const transporter = nodemailer.createTransport(
    EMAIL_HOST
      ? { host: EMAIL_HOST, port: Number(EMAIL_PORT || 465), secure: Number(EMAIL_PORT || 465) === 465, auth: { user: EMAIL_USER, pass: EMAIL_PASS } }
      : { service: 'gmail', auth: { user: EMAIL_USER, pass: EMAIL_PASS } },
  );

  try {
    await transporter.sendMail({
      from: `"Buying Verdict Contact Form" <${EMAIL_USER}>`,
      to: CONTACT_TO || EMAIL_USER,
      replyTo: `"${cleanName.replace(/"/g, '')}" <${cleanEmail}>`,
      subject: `Buying Verdict contact: ${cleanName}`,
      text: `From: ${cleanName} <${cleanEmail}>\n\n${cleanMessage}`,
    });
    return res.status(200).json({ success: true });
  } catch (err) {
    console.error('Contact form send failed:', err);
    return res.status(500).json({ success: false, message: 'Could not send your message. Please try again later.' });
  }
}
