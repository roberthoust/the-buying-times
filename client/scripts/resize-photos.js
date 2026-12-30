// Writes smaller WebP copies of every product photo into dist, after the
// build (see src/lib/photo.js). The originals stay as they are: link previews
// use them, and so do browsers that can't pick a size.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createJimp } from '@jimp/core';
import webp from '@jimp/wasm-webp';
import { defaultFormats, defaultPlugins } from 'jimp';
import { PHOTO_WIDTHS, smallPhoto } from '../src/lib/photo.js';

const QUALITY = 80;
const Jimp = createJimp({ formats: [...defaultFormats, webp], plugins: defaultPlugins });
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'images', 'reviews');

const photos = (await readdir(dir, { recursive: true })).filter((f) => f.endsWith('.jpg')).map((f) => path.join(dir, f));
for (const file of photos) {
  const original = await Jimp.read(await readFile(file));
  for (const width of PHOTO_WIDTHS) {
    // A photo narrower than this keeps its own size.
    const copy = original.width > width ? original.clone().resize({ w: width }) : original;
    await writeFile(smallPhoto(file, width), await copy.getBuffer('image/webp', { quality: QUALITY }));
  }
}
console.log(`resized ${photos.length} photos to ${PHOTO_WIDTHS.join(', ')} px`);
