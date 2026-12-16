// Small in-memory rate limiter for Vercel functions. Each function instance
// keeps its own counts, so this slows bots down rather than being a hard
// guarantee; Vercel's firewall can add a hard limit on top.
export function createRateLimiter({ limit, windowMs }) {
  const hits = new Map();
  return function allow(key, now = Date.now()) {
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) {
      hits.set(key, recent);
      return false;
    }
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 5000) hits.clear(); // keep memory bounded
    return true;
  };
}

export function clientIp(req) {
  const forwarded = req.headers?.['x-forwarded-for'];
  return (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') || req.headers?.['x-real-ip'] || 'unknown';
}
