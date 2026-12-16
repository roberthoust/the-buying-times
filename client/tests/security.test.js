import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRateLimiter, clientIp } from '../pipeline/rateLimit.js';
import contact from '../api/contact.js';
import session from '../api/admin/session.js';

function fakeRes() {
  const res = { statusCode: 200, headers: {}, body: null };
  res.status = (s) => { res.statusCode = s; return res; };
  res.json = (b) => { res.body = b; return res; };
  res.setHeader = (k, v) => { res.headers[k] = v; };
  return res;
}
const req = (body, ip = '1.2.3.4') => ({ method: 'POST', body, headers: { 'x-forwarded-for': `${ip}, 10.0.0.1` } });

test('rate limiter allows up to the limit per key, then resets after the window', () => {
  const allow = createRateLimiter({ limit: 2, windowMs: 1000 });
  assert.equal(allow('a', 0), true);
  assert.equal(allow('a', 10), true);
  assert.equal(allow('a', 20), false);
  assert.equal(allow('b', 20), true);
  assert.equal(allow('a', 1500), true);
  assert.equal(clientIp(req({})), '1.2.3.4');
});

test('contact form: honeypot and too-fast submissions are dropped quietly', async () => {
  delete process.env.EMAIL_USER;
  let res = fakeRes();
  await contact(req({ name: 'Bot', email: 'b@x.com', message: 'hi', website: 'spam.example' }), res);
  assert.deepEqual([res.statusCode, res.body.success], [200, true]);
  res = fakeRes();
  await contact(req({ name: 'Bot', email: 'b@x.com', message: 'hi', elapsedMs: 500 }), res);
  assert.deepEqual([res.statusCode, res.body.success], [200, true]);
});

test('contact form: 3 messages per 10 minutes per IP', async () => {
  const codes = [];
  for (let i = 0; i < 4; i++) {
    const res = fakeRes();
    await contact(req({ name: 'Pat', email: 'p@x.com', message: 'hello', elapsedMs: 9000 }, '9.9.9.9'), res);
    codes.push(res.statusCode);
  }
  // Not configured -> 500 for allowed ones, 429 once over the limit.
  assert.deepEqual(codes, [500, 500, 500, 429]);
});

test('admin sign-in: short passwords refused, attempts limited', async () => {
  process.env.ADMIN_SESSION_SECRET = 's'.repeat(40);
  process.env.ADMIN_PASSWORD = 'short';
  let res = fakeRes();
  await session(req({ password: 'short' }, '5.5.5.5'), res);
  assert.equal(res.statusCode, 500);

  process.env.ADMIN_PASSWORD = 'a-long-enough-password-123';
  res = fakeRes();
  await session(req({ password: 'a-long-enough-password-123' }, '5.5.5.5'), res);
  assert.equal(res.statusCode, 200);
  assert.match(res.headers['Set-Cookie'], /HttpOnly; Secure; SameSite=Strict/);

  const codes = [];
  for (let i = 0; i < 5; i++) {
    res = fakeRes();
    await session(req({ password: 'a-long-enough-password-123' }, '6.6.6.6'), res);
    codes.push(res.statusCode);
  }
  assert.deepEqual(codes, [200, 200, 200, 200, 200]);
  res = fakeRes();
  await session(req({ password: 'a-long-enough-password-123' }, '6.6.6.6'), res);
  assert.equal(res.statusCode, 429);
});
