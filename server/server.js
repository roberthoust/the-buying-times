const express = require('express');
const axios = require('axios');
const bodyParser = require('body-parser');
const cors = require('cors');

const app = express();
const PORT = 4000; // Or any port

app.use(cors());
app.use(bodyParser.json());

const RECAPTCHA_SECRET = '6Lcz1XorAAAAAA-TMxyYaCPZHXYmC-fdosmYuffs'; // from Google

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

    if (data.success && data.score >= 0.5) {
      res.json({ success: true });
    } else {
      res.status(403).json({ success: false, message: 'Failed captcha verification' });
    }
  } catch (err) {
    res.status(500).json({ success: false, message: 'Verification error' });
  }
});

app.listen(PORT, () => {
  console.log(`Captcha verification server running on port ${PORT}`);
});