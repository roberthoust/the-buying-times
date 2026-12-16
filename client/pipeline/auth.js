// Admin sign-in: one password (ADMIN_PASSWORD) and a signed, HttpOnly cookie
// that lasts 8 hours. The cookie is "<expiry>.<HMAC of expiry>" signed with
// ADMIN_SESSION_SECRET, so it can't be forged without the secret.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const COOKIE = 'bv_admin';
const MAX_AGE = 8 * 60 * 60; // seconds

const sha = (s) => createHash('sha256').update(String(s)).digest();
const sign = (value, secret) => createHmac('sha256', secret).update(value).digest('base64url');

export function passwordMatches(given, expected = process.env.ADMIN_PASSWORD) {
  if (!expected || typeof given !== 'string') return false;
  return timingSafeEqual(sha(given), sha(expected)); // same length, constant time
}

export function makeSession(secret = process.env.ADMIN_SESSION_SECRET, now = Date.now()) {
  if (!secret || secret.length < 32) throw new Error('ADMIN_SESSION_SECRET must be set (32+ characters)');
  const exp = String(Math.floor(now / 1000) + MAX_AGE);
  return `${exp}.${sign(exp, secret)}`;
}

export function sessionValid(token, secret = process.env.ADMIN_SESSION_SECRET, now = Date.now()) {
  if (!secret || typeof token !== 'string') return false;
  const [exp, mac] = token.split('.');
  if (!exp || !mac) return false;
  const expected = Buffer.from(sign(exp, secret));
  const got = Buffer.from(mac);
  if (got.length !== expected.length || !timingSafeEqual(got, expected)) return false;
  return Number(exp) * 1000 > now;
}

export function readCookie(req, name = COOKIE) {
  const header = req.headers?.cookie || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

export const sessionCookie = (token) =>
  `${COOKIE}=${token}; Path=/api/admin; HttpOnly; Secure; SameSite=Strict; Max-Age=${MAX_AGE}`;
export const clearCookie = () => `${COOKIE}=; Path=/api/admin; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

export const isAdmin = (req) => sessionValid(readCookie(req));
