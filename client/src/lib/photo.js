// Smaller copies of the product photos. The build (scripts/resize-photos.js)
// writes a WebP copy of every photo at each width, and the browser picks the
// one that fits the screen.
export const PHOTO_WIDTHS = [160, 480, 800, 1200];

const REVIEW_PHOTO = /^\/images\/reviews\/[^/]+\/[^/]+\.jpg$/;

export const smallPhoto = (src, width) => src.replace(/\.jpg$/, `-${width}.webp`);

// The image attributes for a product photo. `sizes` is how wide the photo is
// drawn on the page. The copies only exist in a build, so the dev server and
// photos from anywhere else use the original.
export function photo(src, sizes, built = import.meta.env?.PROD) {
  if (!built || !REVIEW_PHOTO.test(src || '')) return { src };
  return { sizes, srcSet: PHOTO_WIDTHS.map((w) => `${smallPhoto(src, w)} ${w}w`).join(', '), src };
}
