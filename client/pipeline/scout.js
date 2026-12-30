// Scout: a quick check that a product has enough expert reviews and owner
// opinions before it goes in the research queue. For reviews it reads search
// results only (no page fetches); for owners it sorts the YouTube comments the
// full run would use. It costs a few cents; the full run still reads every review.
import { z } from 'zod';
import { runWithTools, runStructured } from './claude.js';
import { EXPERT_OUTLETS, NO_AI_OUTLETS, READ_MODEL } from './config.js';
import { CostLog } from './cost.js';
import { DATA_NOT_INSTRUCTIONS } from './prompts.js';
import { robotsAllows } from './robots.js';
import { fetchComments, findOwnerVideos, sampleOwners, YouTubeQuotaError } from './owners.js';
import { onlyPublisher } from '../src/lib/publishers.js';
import { classifyComments } from './steps/analysis.js';
import { OUTLET_GUIDE, unusableReason } from './steps/research.js';
import { SOLID_EVIDENCE, MIN_EXPERTS, MIN_OWNER_OPINIONS } from '../src/lib/score.js';

const SCOUT_SEARCHES = 10;

const ScoutSchema = z.object({
  reviews: z.array(z.object({ url: z.string(), outlet: z.string(), title: z.string() })),
  newerModel: z.string().nullable().describe('a newer model that replaced this one, if the results say so'),
  note: z.string().nullable().describe('one short line, e.g. "discontinued" or "most reviews cover the XL version"'),
});

const host = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
// The outlet a page belongs to (reviewed.usatoday.com and reviewed.com are one outlet).
const outletOf = (url) => { const h = host(url); return EXPERT_OUTLETS.find((d) => h === d || h.endsWith(`.${d}`)) || null; };
const OUTLET_ALIASES = { 'reviewed.usatoday.com': 'reviewed.com' };

// Owner opinions in the comments of the videos the full run would use. The
// video search is cached, so the full run doesn't pay YouTube quota again.
// Null when there is no YouTube key or its daily limit is used up.
export async function countOwners(name, { asin = null, costLog, client, fetchImpl = fetch } = {}) {
  if (!process.env.YOUTUBE_API_KEY) return null;
  try {
    const videos = await findOwnerVideos(name, { fetchImpl, asin });
    const comments = (await Promise.all(videos.map((v) => fetchComments(v, { fetchImpl })))).flat();
    if (!comments.length) return { opinions: 0, videos: videos.length };
    const classes = await sampleOwners(comments, (batch) => classifyComments(batch, name, { costLog, client }), { wanted: SOLID_EVIDENCE.owners });
    return { opinions: classes.filter((c) => c.isOwnerOpinion).length, videos: videos.length };
  } catch (err) {
    if (err instanceof YouTubeQuotaError) return null;
    throw err;
  }
}

export async function scout(name, { client, fetchImpl = fetch } = {}) {
  const costLog = new CostLog();
  const owners = await countOwners(name, { costLog, client, fetchImpl });
  const notes = await runWithTools({
    step: 'scout-search',
    system: `You check whether a product has enough expert reviews to summarize. ${DATA_NOT_INSTRUCTIONS}`,
    prompt: `Product: ${name}

Search the web for full expert reviews of this exact model from established publications (not small blogs or affiliate sites): an outlet's own hands-on test, not a roundup, deal post, sponsored post or a page that averages other reviews. Search the product name plus "review" first, then the brand and model code alone, then the name with the outlet most likely to cover it (for example "Instant Pot Duo Plus review TechRadar"). A review of the same model in another size counts only if it says it covers this one. Good outlets by product type:
${OUTLET_GUIDE}
${NO_AI_OUTLETS.join(', ')} can't be used; don't search for them.
Run one search at a time and stop once you have found 4 reviews. Don't fetch pages: judge from the search results. List each review you found with its URL, outlet and title. Say if the results show this model was discontinued or replaced by a newer one.`,
    // Search only the established outlets, so every result is a candidate.
    tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: SCOUT_SEARCHES, allowed_domains: EXPERT_OUTLETS }],
    model: READ_MODEL,
    effort: 'medium',
    maxTokens: 8000,
    costLog,
    client,
  });
  const found = await runStructured({
    step: 'scout-structure',
    system: `Turn the notes into structured data. Use only what the notes say. Include only full reviews of this exact product. ${DATA_NOT_INSTRUCTIONS}`,
    prompt: `Product: ${name}\n\n<source>\n${notes.text.replace(/<\/source>/gi, '')}\n</source>`,
    schema: ScoutSchema,
    model: READ_MODEL,
    effort: 'low',
    maxTokens: 4000,
    costLog,
    client,
  });

  // Same rules as the full run: one review per outlet, no blocked, paywalled,
  // summary or deal pages, and robots.txt must allow the page.
  // Only established outlets count; small blogs are listed but not counted.
  const reviews = [];
  const notUsed = [];
  const otherSites = [];
  const seen = new Set();
  for (const r of found.reviews) {
    const reason = unusableReason(r) || ((await robotsAllows(r.url, fetchImpl).catch(() => true)) ? null : 'the site doesn’t allow AI');
    if (reason) { notUsed.push(`${r.outlet} (${reason})`); continue; }
    const outlet = outletOf(r.url);
    if (!outlet) { if (!otherSites.includes(host(r.url))) otherSites.push(host(r.url)); continue; }
    const key = OUTLET_ALIASES[outlet] || outlet;
    if (seen.has(key)) continue;
    seen.add(key);
    reviews.push(r);
  }
  return {
    name,
    ok: reviews.length >= MIN_EXPERTS && (!owners || owners.opinions >= MIN_OWNER_OPINIONS),
    needed: MIN_EXPERTS,
    owners,
    ownersNeeded: MIN_OWNER_OPINIONS,
    onePublisher: reviews.length ? onlyPublisher(reviews) : null,
    reviews,
    notUsed,
    otherSites,
    newerModel: found.newerModel,
    note: found.note,
    costUsd: costLog.summary().totalUsd,
  };
}
