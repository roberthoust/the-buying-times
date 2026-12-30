// Product photo sizes, and when the browser keeps the prerendered page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PHOTO_WIDTHS, photo } from '../src/lib/photo.js';
import { canHydrate } from '../src/lib/prerendered.js';

test('a built page offers every width of a product photo, with the original as the fallback', () => {
  const src = '/images/reviews/acme-cans/cover.jpg';
  const out = photo(src, '240px', true);
  assert.equal(out.src, src);
  assert.equal(out.sizes, '240px');
  assert.deepEqual(out.srcSet.split(', '), PHOTO_WIDTHS.map((w) => `/images/reviews/acme-cans/cover-${w}.webp ${w}w`));
});

test('the dev server and photos from elsewhere use the original only', () => {
  assert.deepEqual(photo('/images/reviews/acme-cans/cover.jpg', '240px', false), { src: '/images/reviews/acme-cans/cover.jpg' });
  assert.deepEqual(photo('https://example.com/a.jpg', '240px', true), { src: 'https://example.com/a.jpg' });
  assert.deepEqual(photo(undefined, '240px', true), { src: undefined });
});

test('the prerendered page is kept only at its own address', () => {
  assert.ok(canHydrate('/', { pathname: '/', search: '' }));
  assert.ok(canHydrate('/reviews/a', { pathname: '/reviews/a/', search: '?utm_source=pinterest' }));
  assert.ok(!canHydrate('/404', { pathname: '/reviews/unknown', search: '' }));
  assert.ok(!canHydrate(undefined, { pathname: '/search', search: '?q=sony' }));
  assert.ok(canHydrate('/finder', { pathname: '/finder', search: '' }));
  assert.ok(!canHydrate('/finder', { pathname: '/finder', search: '?type=headphones' }));
});
