// Builds the numbered source list (e1, e2... experts; o1... owners; s1... specs)
// that every claim in a verdict points at.
import { MAX_QUOTE_WORDS } from '../src/lib/verdictSchema.js';

export const EDITOR_SCALE = {
  highly_recommends: { value: 9, label: 'Highly recommends' },
  recommends: { value: 8, label: 'Recommends' },
  recommends_with_reservations: { value: 7, label: 'Recommends with reservations' },
  mixed: { value: 6, label: 'Mixed' },
  does_not_recommend: { value: 3, label: 'Does not recommend' },
};

const shortQuote = (q) => (q && q.trim().split(/\s+/).length <= MAX_QUOTE_WORDS ? q.trim() : undefined);

export function buildSources({ research, owners, ownerComments, today }) {
  const sources = [];
  const byUrl = new Map();
  const byVideo = new Map();

  research.expertReviews.forEach((r, i) => {
    const score = r.publishedScore && r.publishedScore.scale > 0
      ? { value: r.publishedScore.value, scale: r.publishedScore.scale, basis: 'published', label: `Published score: ${r.publishedScore.value}/${r.publishedScore.scale}` }
      : { value: EDITOR_SCALE[r.recommendation].value, scale: 10, basis: 'editor', label: `Editor reading of the review: ${EDITOR_SCALE[r.recommendation].label}` };
    const s = {
      id: `e${i + 1}`, type: 'expert', outlet: r.outlet, title: r.title, url: r.url, checked: today, score,
      ...(r.author ? { author: r.author } : {}), ...(r.published ? { published: r.published } : {}),
      ...(shortQuote(r.quote) ? { quote: shortQuote(r.quote) } : {}),
    };
    sources.push(s);
    byUrl.set(r.url, s.id);
  });

  // A page that is already an expert review keeps its expert id: listing it
  // again as a spec source used to remap its URL to the spec id, so the
  // reviewer's opinions were credited to "specs" (Bose QC Ultra, Dec 2026).
  research.specSources.filter((r) => !byUrl.has(r.url)).forEach((r, i) => {
    sources.push({ id: `s${i + 1}`, type: 'spec', outlet: r.outlet, title: r.title, url: r.url, checked: today });
    byUrl.set(r.url, `s${i + 1}`);
  });

  // One owner source per YouTube video that contributed an owner review or owner comments.
  const ownerVideoIds = new Set([
    ...owners.videoNotes.filter((n) => n.isOwnerReview).map((n) => n.videoId),
    ...ownerComments.map((c) => c.videoId),
  ]);
  let n = 0;
  for (const video of owners.videos.filter((v) => ownerVideoIds.has(v.id))) {
    n++;
    const isReview = owners.videoNotes.some((x) => x.videoId === video.id && x.isOwnerReview);
    const count = ownerComments.filter((c) => c.videoId === video.id).length;
    const parts = [isReview ? 'Owner video' : null, count ? `${count} owner ${count === 1 ? 'comment' : 'comments'}` : null].filter(Boolean);
    sources.push({
      id: `o${n}`, type: 'owner', outlet: `YouTube: ${video.channel}`, title: `${video.title} (${parts.join(' and ')})`,
      url: video.url, checked: today, ...(video.published ? { published: video.published } : {}),
    });
    byVideo.set(video.id, `o${n}`);
  }
  return { sources, byUrl, byVideo };
}
