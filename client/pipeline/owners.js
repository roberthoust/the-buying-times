// Step 2: owner data from official APIs only.
//  - YouTube Data API v3: long-term owner videos and their top comments
//  - Gemini: structured notes on what long-term owners say in those videos
//  - Best Buy Products API (optional): star rating average and count, shown
//    for context only (store ratings do not count as owner opinions)
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { GEMINI_MODEL, LIMITS } from './config.js';

const YT = 'https://www.googleapis.com/youtube/v3';
const LONG_TERM = /(long[- ]?term|months?|year|after\s+\d|\d+\s*(months?|years?)\s*(later|of use)|still worth|regret)/i;

// YouTube's free daily quota (10,000 units, reset at midnight Pacific) is
// the limit on how many products can run a day: one search costs 100 units,
// everything else 1. When it is used up the run stops with this error, and
// the queue puts the product back to wait for the next run.
export class YouTubeQuotaError extends Error {
  constructor() {
    super('YouTube’s daily limit is used up (it resets at midnight Pacific). The product waits for the next run.');
    this.name = 'YouTubeQuotaError';
  }
}

// Searches are cached on disk (YOUTUBE_CACHE_DIR, set by the run scripts) for
// two weeks, so a retry or a re-run of the same product costs no search quota.
const CACHE_DAYS = 14;
const cacheFile = (dir, key) => path.join(dir, `${createHash('sha256').update(key).digest('hex').slice(0, 32)}.json`);
async function cached(key) {
  const dir = process.env.YOUTUBE_CACHE_DIR;
  if (!dir) return null;
  try {
    const { savedAt, data } = JSON.parse(await readFile(cacheFile(dir, key), 'utf8'));
    return Date.now() - Date.parse(savedAt) < CACHE_DAYS * 864e5 ? data : null;
  } catch {
    return null;
  }
}
async function remember(key, data) {
  const dir = process.env.YOUTUBE_CACHE_DIR;
  if (!dir) return;
  await mkdir(dir, { recursive: true });
  await writeFile(cacheFile(dir, key), JSON.stringify({ savedAt: new Date().toISOString(), data }));
}

async function yt(endpoint, params, fetchImpl, { cache = false } = {}) {
  const key = `${endpoint}?${new URLSearchParams(params)}`; // never includes the API key
  if (cache) {
    const hit = await cached(key);
    if (hit) return hit;
  }
  const qs = new URLSearchParams({ ...params, key: process.env.YOUTUBE_API_KEY });
  const res = await fetchImpl(`${YT}/${endpoint}?${qs}`);
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    if (res.status === 429 || (res.status === 403 && /quotaExceeded|rateLimitExceeded|dailyLimitExceeded/.test(body))) throw new YouTubeQuotaError();
    throw new Error(`YouTube API ${endpoint} failed: ${res.status}`);
  }
  const data = await res.json();
  if (cache) await remember(key, data).catch(() => {});
  return data;
}

// Words that identify the product in a video title. Years, sizes, brackets and
// filler ("laptop", "wireless") are dropped, and hyphens ignored (WH-1000XM5 =
// WH1000XM5): a full shop name like "Apple MacBook Air 15-inch M4 (2025)"
// otherwise matched no real video title ("M4 MacBook Air 3 months later").
const FILLER = new Set(['the', 'and', 'with', 'for', 'new', 'inch', 'laptop', 'wireless', 'wired', 'bluetooth', 'portable', 'edition', 'version', 'gen', 'model', 'black', 'white', 'silver']);
const normalize = (text) => text.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/(\w)-(?=\w)/g, '$1').replace(/[^a-z0-9]+/g, ' ').trim();
export function keyWords(productName) {
  return normalize(productName).split(' ')
    .filter((w) => w.length > 1 && !FILLER.has(w) && !/^(19|20)\d\d$/.test(w) && !/^\d+(inch|in|mm|cm|gb|tb)$/.test(w));
}
export const titleNamesProduct = (title, words) => {
  const t = ` ${normalize(title)} `;
  return words.filter((w) => t.includes(` ${w} `)).length >= Math.ceil(words.length * 0.6);
};

export async function findOwnerVideos(productName, { fetchImpl = fetch } = {}) {
  const words = keyWords(productName);
  const name = words.join(' ') || productName;
  const queries = [`${name} long term review`, `${name} after 1 year`, `${name} months later`, `${name} review`];
  const ids = new Set();
  const named = new Set(); // videos whose search title already names the product
  for (const q of queries) {
    // Enough matching videos found: skip the remaining searches (100 quota units each).
    if (named.size >= LIMITS.youtubeVideos + 2) break;
    const data = await yt('search', { part: 'snippet', q, type: 'video', maxResults: '8', relevanceLanguage: 'en' }, fetchImpl, { cache: true });
    for (const item of data.items || []) {
      ids.add(item.id.videoId);
      if (titleNamesProduct(item.snippet?.title || '', words)) named.add(item.id.videoId);
    }
  }
  if (!ids.size) return [];
  const details = await yt('videos', { part: 'snippet,statistics', id: [...ids].slice(0, 50).join(',') }, fetchImpl);
  return (details.items || [])
    .map((v) => ({
      id: v.id,
      url: `https://www.youtube.com/watch?v=${v.id}`,
      title: v.snippet.title,
      channel: v.snippet.channelTitle,
      published: v.snippet.publishedAt?.slice(0, 10),
      views: Number(v.statistics?.viewCount || 0),
      comments: Number(v.statistics?.commentCount || 0),
      longTerm: LONG_TERM.test(v.snippet.title),
    }))
    // Keep videos whose title names the product.
    .filter((v) => titleNamesProduct(v.title, words))
    .sort((a, b) => Number(b.longTerm) - Number(a.longTerm) || b.comments - a.comments)
    .slice(0, LIMITS.youtubeVideos);
}

export async function fetchComments(video, { fetchImpl = fetch } = {}) {
  if (!video.comments) return [];
  const data = await yt('commentThreads', {
    part: 'snippet', videoId: video.id, maxResults: String(LIMITS.commentsPerVideo), order: 'relevance', textFormat: 'plainText',
  }, fetchImpl).catch(() => ({ items: [] })); // comments can be turned off
  return (data.items || []).map((t) => {
    const s = t.snippet.topLevelComment.snippet;
    return {
      id: t.id,
      videoId: video.id,
      text: String(s.textDisplay || '').slice(0, LIMITS.maxCommentChars),
      likes: s.likeCount || 0,
      published: s.publishedAt?.slice(0, 10),
    };
  });
}

export const VideoNotesSchema = z.object({
  isOwnerReview: z.boolean().describe('true only if the presenter says they own and have used the product themselves'),
  ownershipDuration: z.string().nullable(),
  wouldRecommend: z.enum(['yes', 'no', 'mixed', 'unclear']),
  praises: z.array(z.string()),
  complaints: z.array(z.string()),
  problemsOverTime: z.array(z.string()).describe('durability or reliability problems that appeared after weeks or months'),
});

export async function videoNotes(video, productName, { costLog, ai } = {}) {
  ai = ai || new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: [{
      role: 'user',
      parts: [
        { fileData: { fileUri: video.url, mimeType: 'video/*' } },
        { text: `This video is about the ${productName}. Summarize only what the presenter says about their own experience owning it. Do not copy long passages. If they do not own it, set isOwnerReview to false.` },
      ],
    }],
    config: {
      responseMimeType: 'application/json',
      responseJsonSchema: z.toJSONSchema(VideoNotesSchema),
      mediaResolution: 'MEDIA_RESOLUTION_LOW', // cheaper: about 100 tokens per second of video
    },
  });
  costLog?.addGemini('owner-video-notes', GEMINI_MODEL, response.usageMetadata);
  return VideoNotesSchema.parse(JSON.parse(response.text));
}

export async function bestBuyRating(productName, { fetchImpl = fetch } = {}) {
  const key = process.env.BESTBUY_API_KEY;
  if (!key) return null;
  const terms = productName.split(/\s+/).map((w) => `search=${encodeURIComponent(w)}`).join('&');
  const res = await fetchImpl(`https://api.bestbuy.com/v1/products(${terms})?apiKey=${key}&format=json&show=name,customerReviewAverage,customerReviewCount,url&pageSize=3`);
  if (!res.ok) return null;
  const data = await res.json();
  const top = (data.products || []).find((p) => p.customerReviewCount);
  return top ? { name: top.name, average: top.customerReviewAverage, count: top.customerReviewCount, url: top.url } : null;
}

export async function gatherOwnerData(product, { costLog, fetchImpl = fetch, ai, videos = null } = {}) {
  const result = { videos: [], comments: [], videoNotes: [], bestBuy: null, notes: [] };
  if (!process.env.YOUTUBE_API_KEY) {
    result.notes.push('YOUTUBE_API_KEY is not set, so no owner videos or comments were gathered.');
  } else {
    result.videos = videos ?? await findOwnerVideos(product.name, { fetchImpl });
    const perVideo = await Promise.all(result.videos.map((video) => fetchComments(video, { fetchImpl })));
    result.comments = perVideo.flat();
    if (!process.env.GEMINI_API_KEY) {
      result.notes.push('GEMINI_API_KEY is not set, so owner videos were not summarized.');
    } else {
      const longTerm = result.videos.filter((v) => v.longTerm).slice(0, LIMITS.geminiVideos);
      const settled = await Promise.allSettled(longTerm.map((video) => videoNotes(video, product.name, { costLog, ai })));
      settled.forEach((r, i) => {
        if (r.status === 'fulfilled') result.videoNotes.push({ videoId: longTerm[i].id, ...r.value });
        else result.notes.push(`Could not summarize ${longTerm[i].url}: ${r.reason?.message}`);
      });
      // Every video failing usually means a setup problem (key or model), not a bad video.
      if (longTerm.length && !result.videoNotes.length) {
        result.notes.push(`Gemini summarized none of ${longTerm.length} videos. Check GEMINI_API_KEY and GEMINI_MODEL.`);
      }
    }
  }
  result.bestBuy = await bestBuyRating(product.name, { fetchImpl }).catch(() => null);
  return result;
}
