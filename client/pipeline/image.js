// Product photo for a verdict: the manufacturer's own official image (press
// kit or product page), which brands publish for editorial use. It is only a
// candidate: the editor sees it in /admin and decides whether to use it, and
// the page credits the brand. Runs in the pipeline on the editor's Mac, and in
// /admin when the editor pastes an image link (setDraftPhoto in review.js).
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { robotsAllows } from './robots.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAX_DOWNLOAD = 15 * 1024 * 1024; // press images can be large; we shrink them
const MAX_SIDE = 1200;
const TYPES = ['image/jpeg', 'image/png'];

export const hasLocalImage = (slug) => existsSync(path.join(ROOT, 'public', 'images', 'reviews', slug, 'cover.jpg'));

// Only plain https links to public hosts (no IP addresses, no localhost).
export function safeImageUrl(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return false;
  const host = u.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return false;
  if (/^[\d.]+$/.test(host) || host.includes(':')) return false; // IPv4 / IPv6 literals
  return true;
}

// Downloads the image, checks it really is a JPEG or PNG, and shrinks it to a
// web-sized JPEG. Returns null (with a reason) instead of throwing, because a
// missing photo should never stop a verdict draft.
export async function fetchOfficialImage(candidate, { fetchImpl = fetch, brand } = {}) {
  if (!candidate?.imageUrl) return { image: null, reason: 'No official product image was found.' };
  const { imageUrl, pageUrl } = candidate;
  if (!safeImageUrl(imageUrl)) return { image: null, reason: `Image link not allowed: ${imageUrl}` };
  if (!(await robotsAllows(imageUrl, fetchImpl).catch(() => true))) return { image: null, reason: `robots.txt does not allow ${imageUrl}` };
  try {
    const res = await fetchImpl(imageUrl, { redirect: 'follow', signal: AbortSignal.timeout(20000) });
    const type = (res.headers.get('content-type') || '').split(';')[0].trim();
    if (!res.ok) return { image: null, reason: `Image download failed (${res.status}).` };
    if (!TYPES.includes(type)) return { image: null, reason: `Not a JPEG or PNG (${type || 'unknown type'}).` };
    if (Number(res.headers.get('content-length') || 0) > MAX_DOWNLOAD) return { image: null, reason: 'Image file is too large.' };
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > MAX_DOWNLOAD) return { image: null, reason: 'Image file is too large.' };
    const { Jimp } = await import('jimp'); // decoding also proves it is a real image
    const img = await Jimp.read(bytes);
    if (img.width < 400 || img.height < 300) return { image: null, reason: `Image is too small (${img.width}x${img.height}).` };
    img.scaleToFit({ w: MAX_SIDE, h: MAX_SIDE });
    const jpeg = await img.getBuffer('image/jpeg', { quality: 82 });
    return {
      image: {
        base64: jpeg.toString('base64'),
        width: img.width,
        height: img.height,
        sourceUrl: imageUrl,
        pageUrl: pageUrl || null,
        credit: brand ? `Image: ${brand}` : 'Image: manufacturer',
      },
      reason: null,
    };
  } catch (err) {
    return { image: null, reason: `Could not use the image: ${err.message}` };
  }
}
