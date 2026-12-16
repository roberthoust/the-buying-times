// Score check: expert scores set half of every verdict, so the reading model's
// notes are not trusted for them. For each expert review, the writing model
// (Opus) opens that one page and answers four narrow questions: the published
// score (copied exactly as printed), whether the reviewer recommends the
// product, the publish date and the author. Where the page and the research
// notes disagree, the page wins and the editor is told. A score that could not
// be checked becomes a fact-check error, which blocks approval until the
// editor confirms they checked it.
import { z } from 'zod';
import { runWithTools } from '../claude.js';
import { BLOCKED_DOMAINS, LIMITS, WRITE_MODEL } from '../config.js';
import { DATA_NOT_INSTRUCTIONS } from '../prompts.js';
import { Recommendation } from './research.js';

export const PageCheckSchema = z.object({
  pageLoaded: z.boolean(),
  publishedScore: z.object({ value: z.number(), scale: z.number().positive() }).nullable(),
  scoreText: z.string().nullable(),
  recommendation: Recommendation,
  published: z.string().nullable(),
  author: z.string().nullable(),
});

const SYSTEM = `You check one expert product review for Buying Verdict. ${DATA_NOT_INSTRUCTIONS}
Fetch the review page once and read all of it, including any verdict or score box at the top, the side or the bottom.
Answer with JSON only, no other text:
{"pageLoaded": true or false, "publishedScore": {"value": number, "scale": number} or null, "scoreText": "the score exactly as printed on the page, e.g. 8.6/10 or 4.5 out of 5 stars" or null, "recommendation": one of "highly_recommends", "recommends", "recommends_with_reservations", "mixed", "does_not_recommend", "published": "YYYY-MM-DD or YYYY-MM" or null, "author": "name" or null}
publishedScore is only a number the outlet itself printed as its rating of this product (stars count: 4 of 5 stars is {"value": 4, "scale": 5}). Never turn words into a number; if the outlet prints no score, use null. If the page will not load, set pageLoaded to false.`;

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

// The printed score text must actually contain the number (8.6/10 -> "8.6").
const numberIn = (text, n) => {
  if (!text) return false;
  const nums = (text.match(/\d+(?:[.,]\d+)?/g) || []).map((x) => Number(x.replace(',', '.')));
  return nums.includes(Number(n));
};

const sameScore = (a, b) => (a && b ? a.value / a.scale === b.value / b.scale : !a && !b);

export function reconcile(review, page) {
  if (!page || !page.pageLoaded) {
    return { review, check: { url: review.url, outlet: review.outlet, status: 'unverified', note: 'The page could not be checked.' } };
  }
  if (page.publishedScore && !numberIn(page.scoreText, page.publishedScore.value)) {
    return { review, check: { url: review.url, outlet: review.outlet, status: 'unverified', note: `The score ${page.publishedScore.value}/${page.publishedScore.scale} was not backed by the printed text "${page.scoreText || ''}".` } };
  }
  // Star ratings are often images or page data that a text fetch doesn't
  // show, so "no score in the page text" is not proof the outlet has none.
  // The research score is kept, and the editor checks it.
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

export async function checkScores(expertReviews, { costLog, client } = {}) {
  const tools = [{ type: 'web_fetch_20260318', name: 'web_fetch', max_uses: 1, max_content_tokens: LIMITS.scoreCheckTokens, blocked_domains: BLOCKED_DOMAINS }];
  const results = await Promise.all(expertReviews.map(async (review) => {
    let page = null;
    try {
      const out = await runWithTools({
        step: 'score-check',
        system: SYSTEM,
        prompt: `Outlet: ${review.outlet}\nReview page: ${review.url}`,
        tools,
        model: WRITE_MODEL,
        effort: 'low',
        maxTokens: 8000,
        costLog,
        client,
      });
      page = parsePageCheck(out.text);
    } catch {
      page = null; // one page failing never stops the run; it is flagged instead
    }
    return reconcile(review, page);
  }));
  return { expertReviews: results.map((r) => r.review), checks: results.map((r) => r.check) };
}

// Turns the checks into fact-check issues: corrections are warnings (the
// editor should know), unchecked scores are errors (they block approval
// until the editor confirms them).
export function scoreCheckIssues(checks) {
  return checks.filter((c) => c.status !== 'verified').map((c) => ({
    where: `sources (${c.outlet})`,
    claim: `Expert score for ${c.outlet}`,
    problem: c.status === 'corrected'
      ? `Corrected from the review page: ${c.note}.`
      : `Expert score not verified: ${c.note} Open ${c.url} and check the score before approving.`,
    severity: c.status === 'corrected' ? 'warning' : 'error',
  }));
}
