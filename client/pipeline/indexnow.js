// IndexNow: tells Bing (and the engines that share its pings: Yandex, Seznam,
// Naver; Bing also feeds DuckDuckGo, Yahoo and ChatGPT search) which pages
// are new or changed, so they are crawled within hours instead of days.
// Google does not take part; it reads the sitemap.
//
// The key is public by design: search engines check that
// https://buyingverdict.com/<key>.txt holds it, which proves we own the site.
import { SITE_URL } from '../src/lib/site.js';

export const INDEXNOW_KEY = '4ec8538d152e297137e107f58084bd2e';
const ENDPOINT = 'https://api.indexnow.org/indexnow';

// Verdict pages approved or updated in the last `days` days (by their
// "updated" date), plus the pages that list them, and "common problems"
// pages approved or updated in the same window.
// A "Best X for a use" ranking is sent when it or one of its picks is fresh:
// its own page, or the /best/<type> page it is a section of.
export function recentUrls(verdicts, { now = new Date(), days = 2, problems = [], usePages = [] } = {}) {
  const since = new Date(now.getTime() - days * 864e5).toISOString().slice(0, 10);
  const isFresh = (x) => x.slug && (x.updated || x.published || '') >= since;
  const fresh = verdicts.filter(isFresh);
  const freshProblems = problems.filter(isFresh).map((p) => `${SITE_URL}/problems/${p.slug}`);
  const freshUses = [...new Set(usePages.filter((p) => p.picks.some((x) => isFresh(x.v)) || (p.rankedOn || '') >= since).map((p) => `${SITE_URL}${p.path.split('#')[0]}`))];
  if (!fresh.length) return [...freshProblems, ...freshUses];
  return [...fresh.map((v) => `${SITE_URL}/reviews/${v.slug}`), `${SITE_URL}/reviews`, `${SITE_URL}/`, ...freshProblems, ...freshUses];
}

export async function submitUrls(urls, { fetchImpl = fetch, key = INDEXNOW_KEY } = {}) {
  if (!urls.length) return { submitted: 0, status: null };
  const res = await fetchImpl(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: new URL(SITE_URL).host, key, keyLocation: `${SITE_URL}/${key}.txt`, urlList: urls }),
  });
  // 200 and 202 both mean accepted.
  if (res.status !== 200 && res.status !== 202) throw new Error(`IndexNow refused the URLs: ${res.status}`);
  return { submitted: urls.length, status: res.status };
}
