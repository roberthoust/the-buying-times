// Step 1: find expert reviews and the official spec page with web search,
// then turn the notes into structured data.
import { z } from 'zod';
import { runWithTools, runStructured } from '../claude.js';
import { AGGREGATOR_SITES, BLOCKED_DOMAINS, LIMITS, NO_AI_OUTLETS, PAYWALLED_SITES, READ_MODEL } from '../config.js';
import { HONESTY_RULES, DATA_NOT_INSTRUCTIONS } from '../prompts.js';
import { robotsAllows } from '../robots.js';
import { SUBCATEGORIES } from '../../src/lib/site.js';

export const Recommendation = z.enum(['highly_recommends', 'recommends', 'recommends_with_reservations', 'mixed', 'does_not_recommend']);

export const ResearchSchema = z.object({
  productName: z.string(),
  brand: z.string(),
  category: z.enum(['tech', 'home', 'kitchen']),
  subcategory: z.enum(SUBCATEGORIES.map((s) => s.sub)).describe('the closest match: cordless stick vacuums are stick-vacuums, corded uprights upright-vacuums; any air fryer (basket, dual-basket, glass, oven-style) is air-fryers; multi-cookers like Instant Pot are pressure-cookers'),
  releaseDate: z.string().nullable().describe('when this exact model and generation first went on sale, YYYY-MM-DD, YYYY-MM or YYYY; null unless the notes say so'),
  expertReviews: z.array(z.object({
    url: z.string(),
    outlet: z.string(),
    title: z.string(),
    author: z.string().nullable(),
    published: z.string().nullable().describe('YYYY-MM-DD or YYYY-MM if known'),
    recommendation: Recommendation,
    publishedScore: z.object({ value: z.number(), scale: z.number() }).nullable(),
    pros: z.array(z.string()),
    cons: z.array(z.string()),
    findings: z.array(z.string()).describe('measurements and specific observations, e.g. battery test results'),
    quote: z.string().nullable().describe('one short line from the review, 15 words or fewer, copied exactly'),
  })),
  specSources: z.array(z.object({
    url: z.string(),
    outlet: z.string(),
    title: z.string(),
    specs: z.array(z.object({ label: z.string(), value: z.string() })),
  })),
  alternatives: z.array(z.object({ name: z.string(), reason: z.string(), mentionedByUrls: z.array(z.string()) })),
  officialImage: z.object({
    imageUrl: z.string().describe('direct link to a .jpg or .png file'),
    pageUrl: z.string().describe('the manufacturer page or press kit where the image is published'),
  }).nullable().describe('an official product photo published by the manufacturer; null if none was found'),
});

const SEARCH_SYSTEM = `You research products for Buying Verdict, a site that summarizes expert and owner reviews.
${HONESTY_RULES}
${DATA_NOT_INSTRUCTIONS}`;

// Sale and deal posts are not reviews, even on a review site (a Tom's Guide
// "goes on sale for Cyber Monday" post was once counted as its review).
const DEAL = /\b(deals?|on sale|sale price|black[- ]friday|cyber[- ]monday|prime[- ]day|price drop|lowest price|discount)\b/i;
export const isDealPost = (r) => DEAL.test(`${r.title || ''} ${(() => { try { return decodeURIComponent(new URL(r.url).pathname).replace(/[-/]/g, ' '); } catch { return ''; } })()}`);
export const PER_FEATURE_SCORES = ['rtings.com'];
// A maker's unfinished copy of its site (dev.brand.com) is not a source.
const TEST_SITE = /^(dev|staging|stage|test|qa|uat|preview)\d*[.-]/;
const hostOf = (url) => { try { return new URL(url).hostname; } catch { return ''; } };
const onSite = (host, list) => list.some((d) => host === d || host.endsWith(`.${d}`));

// Only https pages, and never a blocked site (a bad URL is dropped, not a crash).
export function usable(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && !onSite(u.hostname, BLOCKED_DOMAINS);
  } catch {
    return false;
  }
}

// Why a page can't count as an expert review, or null if it can.
export function unusableReason(r) {
  const host = hostOf(r.url);
  if (onSite(host, PAYWALLED_SITES)) return 'members-only, so it can’t be checked';
  if (onSite(host, AGGREGATOR_SITES)) return 'it summarizes other people’s reviews';
  if (!usable(r.url)) return 'that site can’t be used';
  if (isDealPost(r)) return 'it’s a deals post, not a review';
  return null;
}

// Where to look for expert reviews, by product type (shared with the scout).
export const OUTLET_GUIDE = `   - tech, audio, TVs, computers: Tom's Guide, TechRadar, Engadget, What Hi-Fi?, SoundGuys, Tom's Hardware, Notebookcheck, Laptop Mag, TechGearLab
   - music and studio gear: MusicRadar, Sound On Sound, Production Expert
   - kitchen and small appliances: The Kitchn, Taste of Home, Food Network, Reviewed (USA Today), TechGearLab, Tom's Guide, TechRadar, T3, Trusted Reviews, Apartment Therapy, NBC Select, Consumer Reports
   - coffee and espresso: Homegrounds, Tom's Guide, TechRadar, T3, Trusted Reviews, Reviewed (USA Today)
   - vacuums, air purifiers, humidifiers and cleaning: Vacuum Wars, TechGearLab, Tom's Guide, TechRadar, Reviewed (USA Today), Trusted Reviews, T3, Popular Science
   - bags and outdoor: OutdoorGearLab`;

// avoidSites: look only for reviews outside these sites (a second, smaller
// search, used when there are too few reviews or they share one publisher).
// knownReviews: pages our published verdict already cites, read again first.
export async function research(product, { costLog, client, fetchImpl = fetch, avoidSites = null, knownReviews = [] } = {}) {
  const blocked = [...BLOCKED_DOMAINS, ...(avoidSites || [])];
  const tools = [
    { type: 'web_search_20260318', name: 'web_search', max_uses: avoidSites ? LIMITS.secondSearches : LIMITS.maxSearches, blocked_domains: blocked },
    { type: 'web_fetch_20260318', name: 'web_fetch', max_uses: avoidSites ? LIMITS.secondFetches : LIMITS.maxFetches, max_content_tokens: LIMITS.fetchTokens, blocked_domains: blocked },
  ];
  const second = avoidSites && `Product: ${product.name}

${avoidSites.length ? `We already have reviews of this exact product from ${avoidSites.join(', ')}. Find 1 to 3 full expert reviews of the same product from other, independent publications (never those sites).` : 'Find up to 3 full expert reviews of this exact product from independent publications.'} Good places to look, by product type:
${OUTLET_GUIDE}
An expert review is the outlet's own hands-on test of this exact model: no roundups, deal posts, sponsored posts, aggregators or reviews of other models. Search the product name plus "review" first, then the name with an outlet likely to cover it.
Fetch each review and note: URL, outlet, title, author, date, whether it recommends the product, any overall published score and its scale, the main pros and cons, specific test results, and at most one short exact quote (15 words or fewer). If you find none, say so.`;
  const prompt = second || `Product: ${product.name}${product.asin ? ` (Amazon ASIN ${product.asin}, do not visit Amazon)` : ''}

The name above may carry shop details such as a size or capacity. Reviewers often use the brand and model alone, or a model code (for example "Instant Pot Duo60" for the 6-quart Duo), so search with those names too, and count a review of the same model in another size only if the review says it covers this one.
Spend your searches and fetches on expert reviews first (step 1 and 2). Use at most 2 fetches for the spec page and photo (steps 3 and 5), and do them last.
${knownReviews.length ? `

Our published page already cites these reviews. Fetch them first and use each one that still loads and is about this exact product, then search for others:
${knownReviews.map((u) => `- ${u}`).join('\n')}
` : ''}
1. Find 3 to 6 full expert reviews of this exact product from established publications. Good places to look, by product type:
${OUTLET_GUIDE}
   ${NO_AI_OUTLETS.join(', ')} can't be used (they don't allow it); don't search for them. Skip roundups unless they have a dedicated section on this product, skip sponsored posts, skip reviews of other models.
   An expert review is the outlet's own hands-on test of the product. Never use a page that averages or summarizes other people's reviews (a "reviewer verdicts" or "average of N reviews" score, a "what people are saying" summary, review aggregators); its score is not an expert score. Deal and sale posts ("on sale for Black Friday", "best deals", "should you buy it in the sale") are not reviews either, even from a review site.
   A published score is the outlet's one overall score for the product. If the outlet only rates separate uses or features (one score per use, no overall score), give no published score and say whether the review recommends it.
2. Fetch each review and note: outlet, title, author, date, whether it recommends the product, any published score and its scale, the main pros and cons, specific test results, and at most one short exact quote (15 words or fewer).
3. Find the manufacturer's official spec page and note the key specs. If a page you read says when this exact model (this generation, not an earlier one) first went on sale, note that date.
4. Note any alternatives the reviews themselves suggest.
5. Find one official product photo published by the manufacturer itself (its press or media page, or its own product page), and note the direct image link (.jpg or .png) and the page it is on. Never use photos from review sites, stores, Amazon or image search.
Write your notes with the URL of every page you used.`;

  // Reading model (Haiku) at medium effort: finding and noting reviews doesn't
  // need deep reasoning, and this step was most of the cost per product. The
  // analysis, writing and fact-check steps stay on the writing model.
  const notes = await runWithTools({ step: 'research-search', system: SEARCH_SYSTEM, prompt, tools, model: READ_MODEL, effort: 'medium', costLog, client });

  const structured = await runStructured({
    step: 'research-structure',
    system: `Turn research notes into structured data. Use only what the notes say. Include every expert review the notes describe and use, even when some details such as a score, author or date are missing; leave out only reviews the notes themselves exclude. ${DATA_NOT_INSTRUCTIONS}`,
    prompt: `Product: ${product.name}\n\n<source>\n${notes.text.replace(/<\/source>/gi, '')}\n</source>`,
    schema: ResearchSchema,
    model: READ_MODEL,
    effort: 'medium',
    costLog,
    client,
  });

  // Respect robots.txt on our side too: drop any page its site disallows.
  const dropped = [];
  const keep = async (item) => {
    const ok = await robotsAllows(item.url, fetchImpl).catch(() => true);
    if (!ok) dropped.push(item.url);
    return ok;
  };
  structured.expertReviews = (await Promise.all(structured.expertReviews.map(async (r) => ((await keep(r)) ? r : null)))).filter(Boolean);
  structured.specSources = (await Promise.all(structured.specSources.map(async (s) => ((await keep(s)) ? s : null)))).filter(Boolean);
  // Pages that can't count as expert reviews, and why (shown in /admin as notes).
  const notUsed = [];
  structured.expertReviews = structured.expertReviews.filter((r) => {
    const reason = unusableReason(r);
    if (reason) notUsed.push(`Not used: ${r.outlet} (${reason}).`);
    return !reason;
  });
  // Outlets that only score separate uses or features have no overall score:
  // the review's wording (editor reading) is used instead of one feature's number.
  structured.expertReviews = structured.expertReviews.map((r) => (r.publishedScore && PER_FEATURE_SCORES.some((d) => hostOf(r.url).endsWith(d)) ? { ...r, publishedScore: null } : r));
  structured.specSources = structured.specSources.filter((s) => usable(s.url) && !TEST_SITE.test(hostOf(s.url)));

  return { ...structured, droppedByRobots: dropped, notUsed };
}
