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
const MIN_LONG_SIDE = 800;  // smaller product shots look soft on the page
const MIN_SHORT_SIDE = 300;
const JPEG_QUALITY = 88;

// JPEG has no transparency. Product shots with a transparent background
// (PNG, WebP) would turn black, hiding a black product, so they go on white.
export function hasTransparency(img) {
  const d = img.bitmap.data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return true;
  return false;
}
function flattenOnWhite(img, Jimp) {
  if (!hasTransparency(img)) return img;
  return new Jimp({ width: img.width, height: img.height, color: 0xffffffff }).composite(img, 0, 0);
}
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const GENERIC_TYPES = ['', 'application/octet-stream', 'binary/octet-stream'];

// What the file really is, from its first bytes (its "magic number").
export function sniffImage(bytes) {
  if (isWebp(bytes)) return 'image/webp';
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  return null;
}
const isWebp = (bytes) => bytes.length > 12 && bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP';

// Jimp plus WebP (many brand sites now serve WebP). Every photo is saved as JPEG.
let reader;
async function imageReader() {
  if (!reader) {
    const [{ createJimp }, { defaultFormats, defaultPlugins }, { default: webp }] = await Promise.all([
      import('@jimp/core'), import('jimp'), import('@jimp/wasm-webp'),
    ]);
    reader = createJimp({ formats: [...defaultFormats, webp], plugins: defaultPlugins });
  }
  return reader;
}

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
    const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!res.ok) return { image: null, reason: `Image download failed (${res.status}).` };
    // Some image servers (Sony's, for one) label photos as a generic download
    // ("application/octet-stream"); for those the file's own first bytes decide.
    if (!TYPES.includes(type) && !GENERIC_TYPES.includes(type)) return { image: null, reason: `Not a JPEG, PNG or WebP image (${type}).` };
    if (Number(res.headers.get('content-length') || 0) > MAX_DOWNLOAD) return { image: null, reason: 'Image file is too large.' };
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > MAX_DOWNLOAD) return { image: null, reason: 'Image file is too large.' };
    return await processImage(bytes, { sourceUrl: imageUrl, pageUrl, brand });
  } catch (err) {
    return { image: null, reason: `Could not use the image: ${err.message}` };
  }
}

// Checks the bytes are a real JPEG, PNG or WebP of a usable size, and turns
// them into a web-sized JPEG on white. Shared by links and uploaded files.
export async function processImage(bytes, { sourceUrl = null, pageUrl = null, brand } = {}) {
  try {
    if (bytes.length > MAX_DOWNLOAD) return { image: null, reason: 'Image file is too large.' };
    const kind = sniffImage(bytes);
    if (!kind) return { image: null, reason: 'The file is not a JPEG, PNG or WebP image.' };
    const Jimp = await imageReader(); // decoding also proves it is a real image
    const img = await Jimp.read(bytes);
    if (Math.max(img.width, img.height) < MIN_LONG_SIDE || Math.min(img.width, img.height) < MIN_SHORT_SIDE) {
      return { image: null, reason: `Image is too small (${img.width}x${img.height}); use one at least ${MIN_LONG_SIDE}px on its long side.` };
    }
    // Only ever shrink: enlarging a small photo makes it blurry.
    if (img.width > MAX_SIDE || img.height > MAX_SIDE) img.scaleToFit({ w: MAX_SIDE, h: MAX_SIDE });
    const flat = flattenOnWhite(img, Jimp);
    const jpeg = await flat.getBuffer('image/jpeg', { quality: JPEG_QUALITY });
    return {
      image: {
        base64: jpeg.toString('base64'),
        width: img.width,
        height: img.height,
        sourceUrl,
        pageUrl: pageUrl || null,
        credit: brand ? `Image: ${brand}` : 'Image: manufacturer',
      },
      reason: null,
    };
  } catch (err) {
    return { image: null, reason: `Could not use the image: ${err.message}` };
  }
}
