// Score check: expert scores set half of every verdict, so the reading model's
// notes are not trusted for them. For each expert review, the writing model
// (Opus) opens that one page and answers narrow questions: the published
// score (copied exactly as printed), whether the reviewer recommends the
// product, the publish date and the author. It also takes the pros, cons and
// test results straight from the page; they replace the research notes, so the
// writer and the fact-check work from what the review really says. Where the
// page and the research notes disagree, the page wins and the draft says so. A score that could not
// be checked becomes a fact-check error, which blocks approval until it
// is confirmed by hand.
import { z } from 'zod';
import { runWithTools } from '../claude.js';
import { BLOCKED_DOMAINS, LIMITS, WRITE_MODEL } from '../config.js';
import { DATA_NOT_INSTRUCTIONS } from '../prompts.js';
import { pageText } from '../pageText.js';
import { robotsAllows } from '../robots.js';
import { Recommendation } from './research.js';

export const PageCheckSchema = z.object({
  pageLoaded: z.boolean(),
  // false when the page summarizes or averages other people's reviews
  // instead of reporting the outlet's own test. Older answers lack it.
  ownReview: z.boolean().optional(),
  publishedScore: z.object({ value: z.number(), scale: z.number().positive() }).nullable(),
  scoreText: z.string().nullable(),
  recommendation: Recommendation,
  published: z.string().nullable(),
  author: z.string().nullable(),
  // What the review says, read from the page itself.
  pros: z.array(z.string()).optional(),
  cons: z.array(z.string()).optional(),
  findings: z.array(z.string()).optional(),
  quote: z.string().nullable().optional(),
});

const SYSTEM = `You check one expert product review for Buying Verdict. ${DATA_NOT_INSTRUCTIONS}
Fetch the review page once and read all of it, including any verdict or score box at the top, the side or the bottom.
Answer with JSON only, no other text:
{"pageLoaded": true or false, "ownReview": true or false, "publishedScore": {"value": number, "scale": number} or null, "scoreText": "the score exactly as printed on the page, e.g. 8.6/10 or 4.5 out of 5 stars" or null, "recommendation": one of "highly_recommends", "recommends", "recommends_with_reservations", "mixed", "does_not_recommend", "published": "YYYY-MM-DD or YYYY-MM" or null, "author": "name" or null, "pros": [], "cons": [], "findings": [], "quote": "..." or null}
pros and cons: up to 6 each, in your own words, only what this page says about this exact product. findings: up to 8 specific test results or observations with their numbers and units exactly as printed (for example "battery lasted 14 hours 37 minutes in the outlet's test"); say when a number is the maker's claim and not the outlet's own test, and never include a result that belongs to another product on the page. quote: one short line that sums up the review, 15 words or fewer, copied exactly, or null.
publishedScore is only a number the outlet itself printed as its rating of this product (stars count: 4 of 5 stars is {"value": 4, "scale": 5}). Never turn words into a number; if the outlet prints no score, use null. ownReview is false when the page is not the outlet's own hands-on review: it averages or summarizes other reviews (for example "Reviewer verdicts: average of 4 video reviews", "what people are saying", a score built from other sites or from user ratings). Then publishedScore must be null, because an average of others is not this outlet's score.
If the page will not load, set pageLoaded to false.`;

// The answer is JSON in the text; take the last {...} block and validate it.
export function parsePageCheck(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const parsed = PageCheckSchema.safeParse(JSON.parse(text.slice(start, end + 1)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

// Star ratings are often drawn as images, which a text fetch can't read. Many
// review pages also state the outlet's own rating as data: schema.org JSON-LD
// (a Review with reviewRating) or microdata, or an accessible label on the
// star image ("4 out of 5 stars"). This reads those from the raw HTML. It
// returns a score only when the page states exactly one: a page that rates
// several products (a best-of list) gives null. aggregateRating is never used,
// because that is readers' ratings, not the outlet's.
const toNum = (x) => (x == null || x === '' ? NaN : Number(String(x).replace(',', '.')));
const decode = (t) => t.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');

function jsonLdRatings(html) {
  const found = [];
  const visit = (node, key) => {
    if (Array.isArray(node)) return node.forEach((n) => visit(n, key));
    if (!node || typeof node !== 'object') return;
    if (key !== 'aggregateRating' && key !== 'itemReviewed') {
      const types = [].concat(node['@type'] || []);
      if (types.includes('Review') && node.reviewRating) {
        const r = node.reviewRating;
        const value = toNum(r.ratingValue);
        const scale = toNum(r.bestRating ?? 5);
        if (value > 0 && scale > 0 && value <= scale) found.push({ value, scale, how: 'the page’s review data' });
      }
    }
    for (const [k, v] of Object.entries(node)) if (k !== 'reviewRating') visit(v, k);
  };
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      visit(JSON.parse(m[1].trim()));
    } catch {
      // one broken block never hides the others
    }
  }
  return found;
}

function microdataRatings(html) {
  // itemprop="reviewRating" ... ratingValue / bestRating, outside aggregateRating.
  const found = [];
  for (const m of html.matchAll(/itemprop=["']reviewRating["']([\s\S]{0,600})/gi)) {
    const chunk = m[1];
    const value = toNum((chunk.match(/itemprop=["']ratingValue["'][^>]*content=["']([\d.,]+)/i) || chunk.match(/content=["']([\d.,]+)["'][^>]*itemprop=["']ratingValue/i) || [])[1]);
    const best = (chunk.match(/itemprop=["']bestRating["'][^>]*content=["']([\d.,]+)/i) || chunk.match(/content=["']([\d.,]+)["'][^>]*itemprop=["']bestRating/i) || [])[1];
    const scale = toNum(best ?? 5);
    if (value > 0 && scale > 0 && value <= scale) found.push({ value, scale, how: 'the page’s rating data' });
  }
  return found;
}

function labelRatings(html) {
  const found = [];
  for (const m of html.matchAll(/(?:aria-label|alt|title)=["']([^"']{0,80})["']/gi)) {
    const label = decode(m[1]);
    const r = label.match(/(?:rat(?:ing|ed)\D{0,12})?(\d+(?:[.,]\d+)?)\s*(?:out of|\/|of)\s*(\d+)\s*(?:stars?)?/i);
    if (!r || !/star|rating|rated/i.test(label)) continue;
    const value = toNum(r[1]);
    const scale = toNum(r[2]);
    if (value > 0 && scale > 0 && value <= scale && scale <= 10) found.push({ value, scale, how: `the star image’s label “${label.trim()}”` });
  }
  return found;
}

export function structuredScore(html) {
  if (!html) return null;
  for (const read of [jsonLdRatings, microdataRatings, labelRatings]) {
    const found = read(html);
    const distinct = [...new Map(found.map((f) => [`${f.value}/${f.scale}`, f])).values()];
    if (distinct.length === 1) {
      const { value, scale, how } = distinct[0];
      return { publishedScore: { value, scale }, scoreText: `${value} out of ${scale} (from ${how})` };
    }
    if (distinct.length > 1) return null; // several ratings: can't tell which is this product's
  }
  return null;
}

const UA = 'BuyingVerdictScoreCheck/1.0 (+https://buyingverdict.com/how-we-make-verdicts)';

// Plain HTTP fetch of the review page (no AI), only where robots.txt allows.
export async function fetchPageHtml(url, { fetchImpl = fetch, timeoutMs = 15000 } = {}) {
  try {
    if (!(await robotsAllows(url, fetchImpl))) return null;
    const res = await fetchImpl(url, { redirect: 'follow', headers: { 'User-Agent': UA, Accept: 'text/html' }, signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok || !/html/i.test(res.headers.get('content-type') || '')) return null;
    return (await res.text()).slice(0, 3_000_000);
  } catch {
    return null;
  }
}

// When the reading of the page text found no score, a score stated in the
// page's data counts as the page's score.
export function withPageData(page, html) {
  if (!page || !page.pageLoaded || page.publishedScore) return page;
  const data = structuredScore(html);
  return data ? { ...page, ...data } : page;
}

// The printed score text must actually contain the number (8.6/10 -> "8.6").
const numberIn = (text, n) => {
  if (!text) return false;
  const nums = (text.match(/\d+(?:[.,]\d+)?/g) || []).map((x) => Number(x.replace(',', '.')));
  return nums.includes(Number(n));
};

const sameScore = (a, b) => (a && b ? a.value / a.scale === b.value / b.scale : !a && !b);

export function reconcile(review, page) {
  if (page?.pageLoaded && page.ownReview === false) {
    return { review: null, check: { url: review.url, outlet: review.outlet, status: 'excluded', note: 'This page summarizes or averages other people’s reviews instead of testing the product itself, so it was removed from the expert reviews.' } };
  }
  if (!page || !page.pageLoaded) {
    return { review, check: { url: review.url, outlet: review.outlet, status: 'unverified', note: 'The page could not be checked.' } };
  }
  if (page.publishedScore && !numberIn(page.scoreText, page.publishedScore.value)) {
    return { review, check: { url: review.url, outlet: review.outlet, status: 'unverified', note: `The score ${page.publishedScore.value}/${page.publishedScore.scale} was not backed by the printed text "${page.scoreText || ''}".` } };
  }
  // Star ratings are often images or page data that a text fetch doesn't
  // show, so "no score in the page text" is not proof the outlet has none.
  // The research score is kept and checked by hand.
  if (review.publishedScore && !page.publishedScore) {
    const was = `${review.publishedScore.value}/${review.publishedScore.scale}`;
    return { review: { ...review, ...(page.published ? { published: page.published } : {}), ...(page.author && !review.author ? { author: page.author } : {}) },
      check: { url: review.url, outlet: review.outlet, status: 'unverified', note: `Research found a published score of ${was}, but the page text shows none (star ratings are often images). Kept ${was}.` } };
  }
  const changes = [];
  const updated = { ...review };
  if (!sameScore(review.publishedScore, page.publishedScore)) {
    const was = review.publishedScore ? `${review.publishedScore.value}/${review.publishedScore.scale}` : 'no published score';
    const now = page.publishedScore ? `${page.publishedScore.value}/${page.publishedScore.scale} ("${page.scoreText}")` : 'no published score';
    changes.push(`score: research said ${was}, the page says ${now}`);
    updated.publishedScore = page.publishedScore;
  }
  if (review.recommendation !== page.recommendation) {
    changes.push(`verdict: research said ${review.recommendation}, the page says ${page.recommendation}`);
    updated.recommendation = page.recommendation;
  }
  if (page.published && review.published !== page.published) updated.published = page.published;
  if (page.author && !review.author) updated.author = page.author;
  return {
    review: updated,
    check: { url: review.url, outlet: review.outlet, status: changes.length ? 'corrected' : 'verified', ...(changes.length ? { note: changes.join('; ') } : {}), ...(page.scoreText ? { scoreText: page.scoreText } : {}) },
  };
}

export async function checkScores(expertReviews, { costLog, client, fetchImpl = fetch } = {}) {
  const tools = [{ type: 'web_fetch_20260318', name: 'web_fetch', max_uses: 1, max_content_tokens: LIMITS.scoreCheckTokens, blocked_domains: BLOCKED_DOMAINS }];
  const results = await Promise.all(expertReviews.map(async (review) => {
    let page = null;
    const html = fetchPageHtml(review.url, { fetchImpl }); // runs alongside the AI read
    try {
      const out = await runWithTools({
        step: 'score-check',
        system: SYSTEM,
        prompt: `Outlet: ${review.outlet}\nReview page: ${review.url}`,
        tools,
        model: WRITE_MODEL,
        effort: 'low',
        maxTokens: 12000,
        costLog,
        client,
      });
      page = parsePageCheck(out.text);
    } catch {
      page = null; // one page failing never stops the run; it is flagged instead
    }
    const raw = await html;
    const checked = reconcile(review, withPageData(page, raw));
    if (!checked.review) return checked;
    const noted = withPageNotes(checked.review, page, raw);
    const text = pageText(raw, FACT_CHECK_CHARS);
    return {
      review: noted.review,
      check: { ...checked.check, ...(noted.dropped.length ? { droppedNotes: noted.dropped } : {}) },
      ...(text.length >= ENOUGH_TEXT ? { page: { url: review.url, outlet: review.outlet, text } } : {}),
    };
  }));
  return { expertReviews: results.map((r) => r.review).filter(Boolean), checks: results.map((r) => r.check), pages: results.map((r) => r.page).filter(Boolean) };
}

const plain = (t) => String(t || '').toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2010-\u2015]/g, '-').replace(/\s+/g, ' ').trim();
const numbersIn = (t) => plain(t).replace(/(\d),(?=\d{3}\b)/g, '$1').match(/\d+(?:\.\d+)?/g) || [];
const FACT_CHECK_CHARS = 24_000; // about 6,000 tokens of each review for the fact-check
const ENOUGH_TEXT = 2000; // shorter page text means the article loads with JavaScript

// Notes taken from the page replace the research notes. When the page's own
// text can be read, code checks them too: a quote must be on the page word for
// word, and every number in a note must be printed there.
export function withPageNotes(review, page, html) {
  if (!page?.pageLoaded || !(page.pros?.length || page.cons?.length || page.findings?.length)) return { review, dropped: [] };
  const text = pageText(html, Infinity);
  const checkable = text.length >= ENOUGH_TEXT;
  const printed = new Set(numbersIn(text));
  const dropped = [];
  const ok = (note) => {
    if (!checkable || numbersIn(note).every((n) => printed.has(n))) return true;
    dropped.push(note);
    return false;
  };
  let quote = page.quote || null;
  if (quote && checkable && !plain(text).includes(plain(quote).replace(/^["']+|["'.]+$/g, ''))) {
    dropped.push(quote);
    quote = null;
  }
  return {
    review: { ...review, pros: (page.pros || []).filter(ok), cons: (page.cons || []).filter(ok), findings: (page.findings || []).filter(ok), quote },
    dropped,
  };
}

// Turns the checks into fact-check issues: corrections are warnings (worth
// knowing), unchecked scores are errors (they block approval
// until confirmed in /admin).
export function scoreCheckIssues(checks) {
  return checks.filter((c) => c.status !== 'verified').map((c) => ({
    where: `sources (${c.outlet})`,
    claim: `Expert score for ${c.outlet}`,
    problem: c.status === 'corrected'
      ? `Corrected from the review page: ${c.note}.`
      : c.status === 'excluded'
        ? `Removed: ${c.note}`
        : `Expert score not verified: ${c.note} Open ${c.url} and check the score before approving.`,
    severity: c.status === 'unverified' ? 'error' : 'warning',
  }));
}
