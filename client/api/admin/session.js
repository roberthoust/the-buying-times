// /api/admin/session
//   GET     -> { signedIn }
//   POST    { password } -> signs in (sets an HttpOnly cookie)
//   DELETE  -> signs out
import { clearCookie, isAdmin, makeSession, passwordMatches, sessionCookie } from '../../pipeline/auth.js';
import { clientIp, createRateLimiter } from '../../pipeline/rateLimit.js';

const allowAttempt = createRateLimiter({ limit: 5, windowMs: 15 * 60 * 1000 }); // 5 tries per 15 minutes per IP
const MIN_PASSWORD_LENGTH = 16;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') return res.status(200).json({ signedIn: isAdmin(req) });

  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', clearCookie());
    return res.status(200).json({ signedIn: false });
  }

  if (req.method === 'POST') {
    if (!process.env.ADMIN_PASSWORD || !process.env.ADMIN_SESSION_SECRET) {
      return res.status(500).json({ error: 'Admin is not configured (ADMIN_PASSWORD and ADMIN_SESSION_SECRET).' });
    }
    if (process.env.ADMIN_PASSWORD.length < MIN_PASSWORD_LENGTH) {
      return res.status(500).json({ error: `ADMIN_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters.` });
    }
    if (!allowAttempt(clientIp(req))) {
      return res.status(429).json({ error: 'Too many sign-in attempts. Try again in 15 minutes.' });
    }
    if (!passwordMatches(req.body?.password)) {
      await new Promise((r) => setTimeout(r, 1000)); // slow down guessing
      return res.status(401).json({ error: 'Wrong password.' });
    }
    res.setHeader('Set-Cookie', sessionCookie(makeSession()));
    return res.status(200).json({ signedIn: true });
  }

  res.setHeader('Allow', 'GET, POST, DELETE');
  return res.status(405).json({ error: 'Method not allowed' });
}
