// Settings for the verdict pipeline. Prices are USD per million tokens,
// checked 2026-12-16 on the Claude and Gemini pricing pages.
// Two models: a cheap one reads (finds and notes the reviews, sorts the YouTube
// comments) and the strongest one writes (analysis, the page, the fact-check).
// CLAUDE_MODEL still works as an override for the writing model.
export const READ_MODEL = process.env.READ_MODEL || 'claude-haiku-5-5';
export const WRITE_MODEL = process.env.WRITE_MODEL || process.env.CLAUDE_MODEL || 'claude-opus-5-5';
export const CLAUDE_MODEL = WRITE_MODEL;
export const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';

export const PRICES = {
  'claude-opus-5-5': { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
  // Haiku 5.5 has two rate cards, chosen by the length of each prompt.
  'claude-haiku-5-5': {
    input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01,
    longPromptTokens: 100_000,
    long: { input: 0.5, output: 2.5, cacheWrite: 0.625, cacheRead: 0.05 },
  },
  webSearchPerThousand: 10,
  // Google no longer gives new API keys access to gemini-2.5-flash.
  'gemini-3.1-flash-lite': { input: 0.25, output: 1.5 },
  'gemini-2.5-flash': { input: 0.3, output: 2.5 },
};

// Sites the research step may never search or fetch.
// Amazon: its policies forbid scraping. Reddit: commercial use needs an agreement.
// Review sites whose robots.txt disallows Claude's agents (checked 2026-12-16).
// Their reviews were always dropped after research had spent searches and
// fetches on them, which left many products with fewer than 3 experts. They
// are now blocked up front. Re-check now and then: npm run check-robots.
export const NO_AI_OUTLETS = [
  'cnet.com', 'pcmag.com', 'theverge.com', 'wired.com', 'seriouseats.com', 'goodhousekeeping.com',
  'nytimes.com', 'zdnet.com', 'digitaltrends.com', 'pcworld.com',
  // Kitchen and home outlets whose robots.txt disallows Claude (checked 2026-12-16).
  'foodandwine.com', 'epicurious.com', 'allrecipes.com', 'bonappetit.com', 'simplyrecipes.com', 'bhg.com',
  'thespruceeats.com', 'thespruce.com', 'marthastewart.com', 'housebeautiful.com', 'delish.com', 'realsimple.com',
  'bestproducts.com', 'coffeegeek.com', 'businessinsider.com', 'forbes.com', 'cnn.com',
  // The web search tool refuses these (found by the scout, 2026-12-16).
  'bbcgoodfood.com', 'travelandleisure.com', 'independent.co.uk',
];
// Sites that average or summarize other people's reviews instead of testing
// the product themselves (HiFiRated's "4.5 / 5" was the average of four
// YouTube reviews). Their scores are not expert reviews, so research never
// uses them. The score check also drops any other page that turns out to be
// a summary (see steps/scorecheck.js).
export const AGGREGATOR_SITES = ['hifirated.com', 'versus.com', 'kagoo.com', 'kagoo.co.uk', 'reviewmeta.com', 'slant.co'];
// Members-only reviews: nothing they say can be checked, so they aren't used
// (RTINGS since 2026-12-16).
export const PAYWALLED_SITES = ['rtings.com'];
// Established review outlets the scout counts (npm run scout). The full run
// can still use other sites, but the scout only counts these, so a product it
// passes has real coverage and not just small blogs. Add an outlet here when
// it publishes its own hands-on tests and its robots.txt allows Claude.
export const EXPERT_OUTLETS = [
  'tomsguide.com', 'techradar.com', 'engadget.com', 'whathifi.com', 'soundguys.com', 'tomshardware.com',
  'notebookcheck.net', 'laptopmag.com', 'techgearlab.com', 'outdoorgearlab.com', 'musicradar.com', 'soundonsound.com',
  'thekitchn.com', 'tasteofhome.com', 'foodnetwork.com', 'reviewed.com', 'reviewed.usatoday.com',
  't3.com', 'trustedreviews.com', 'apartmenttherapy.com', 'nbcnews.com', 'homegrounds.co', 'vacuumwars.com',
  'popsci.com', 'homesandgardens.com', 'livescience.com', 'toptenreviews.com', 'expertreviews.co.uk', 'techhive.com',
  'bobvila.com', 'hgtv.com', 'tastingtable.com', 'idealhome.co.uk', 'which.co.uk', 'androidcentral.com', 'imore.com',
  'gsmarena.com', 'techspot.com', 'gearpatrol.com', 'stuff.tv', 'digitalcameraworld.com', 'dpreview.com', 'space.com', 'gizmodo.com',
];
export const BLOCKED_DOMAINS = ['amazon.com', 'amazon.co.uk', 'amzn.to', 'reddit.com', ...NO_AI_OUTLETS, ...AGGREGATOR_SITES, ...PAYWALLED_SITES];

export const LIMITS = {
  maxSearches: 12,        // web searches per research run (kitchen and home need more, since many sites block AI)
  maxFetches: 9,          // page fetches per research run (up to 6 reviews, spec page, photo page)
  secondSearches: 5,      // the extra search for another publisher
  secondFetches: 3,
  scoreCheckTokens: 12000, // one review page in the score check (the score box can be at the bottom)
  fetchTokens: 6000,      // most text kept from one fetched page; a review's verdict, score, pros and cons come early
  youtubeVideos: 8,       // owner videos to read comments from
  longTermVideos: 3,      // of those, places kept for long-term reviews
  commentsPerVideo: 1000, // comments downloaded per video, newest first (free; 1 quota unit per 100)
  ownersWanted: 200,      // stop sorting comments once this many owners are found
  commentsRead: 2400,     // most comments sorted by the AI per product
  ownersPerVideo: 50,     // one video's commenters can't decide the score
  geminiVideos: 4,        // long-term owner videos to summarize with Gemini
  maxCommentChars: 600,
};
