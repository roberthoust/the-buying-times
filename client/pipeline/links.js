// Weekly check that every source link on a published verdict still works.
// No AI calls. Respects robots.txt: links a site disallows are skipped.
import { robotsAllows } from './robots.js';

const UA = 'BuyingVerdictLinkCheck/1.0 (+https://buyingverdict.com/how-we-make-verdicts)';

export async function checkUrl(url, { fetchImpl = fetch, timeoutMs = 10000 } = {}) {
  if (!(await robotsAllows(url, fetchImpl).catch(() => true))) return { url, ok: null, status: 'skipped (robots.txt)' };
  const attempt = async (method) => {
    const res = await fetchImpl(url, { method, redirect: 'follow', headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(timeoutMs) });
    return res.status;
  };
  try {
    let status = await attempt('HEAD');
    if (status === 405 || status === 403) status = await attempt('GET'); // some sites refuse HEAD
    return { url, ok: status < 400, status };
  } catch (err) {
    return { url, ok: false, status: err.name === 'TimeoutError' ? 'timeout' : 'network error' };
  }
}

export async function checkVerdictLinks(verdicts, { fetchImpl = fetch, now = new Date() } = {}) {
  const broken = [];
  let checked = 0;
  for (const v of verdicts) {
    for (const s of v.sources || []) {
      const result = await checkUrl(s.url, { fetchImpl });
      checked++;
      if (result.ok === false) broken.push({ slug: v.slug, sourceId: s.id, outlet: s.outlet, ...result });
    }
  }
  return { checkedAt: now.toISOString(), verdicts: verdicts.length, linksChecked: checked, broken };
}
