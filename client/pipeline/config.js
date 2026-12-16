// Settings for the verdict pipeline. Prices are USD per million tokens,
// checked 2026-12-16 on the Claude and Gemini pricing pages.
export const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-5';
export const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';

export const PRICES = {
  'claude-opus-5-5': { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
  webSearchPerThousand: 10,
  // Google no longer gives new API keys access to gemini-2.5-flash.
  'gemini-3.1-flash-lite': { input: 0.25, output: 1.5 },
  'gemini-2.5-flash': { input: 0.3, output: 2.5 },
};

// Sites the research step may never search or fetch.
// Amazon: its policies forbid scraping. Reddit: commercial use needs an agreement.
export const BLOCKED_DOMAINS = ['amazon.com', 'amazon.co.uk', 'amzn.to', 'reddit.com'];

export const LIMITS = {
  maxSearches: 8,         // web searches per research run
  maxFetches: 7,          // page fetches per research run (up to 6 reviews + spec page)
  fetchTokens: 6000,      // most text kept from one fetched page; a review's verdict, score, pros and cons come early
  youtubeVideos: 6,       // owner videos to read comments from
  commentsPerVideo: 100,  // top comments per video
  geminiVideos: 4,        // long-term owner videos to summarize with Gemini
  maxCommentChars: 600,
};
