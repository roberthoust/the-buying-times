// Store click tracking: the right event and details reach Google Analytics,
// and nothing breaks when analytics isn't there.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { pageTypeFromPath, trackStoreClick, STORE_CLICK_EVENT } from '../src/lib/analytics.js';

afterEach(() => { delete globalThis.window; });

test('page types come from the path', () => {
  assert.equal(pageTypeFromPath('/'), 'home');
  assert.equal(pageTypeFromPath('/reviews/jbl-flip-6'), 'verdict');
  assert.equal(pageTypeFromPath('/reviews'), 'verdict_list');
  assert.equal(pageTypeFromPath('/category/audio/headphones'), 'verdict_list');
  assert.equal(pageTypeFromPath('/compare/jbl-flip-6-vs-jbl-charge-5'), 'comparison');
  assert.equal(pageTypeFromPath('/best/headphones/'), 'best_guide');
  assert.equal(pageTypeFromPath('/about'), 'other');
});

test('a store click sends one beacon event with product, button and page type', () => {
  const calls = [];
  globalThis.window = { gtag: (...args) => calls.push(args), location: { pathname: '/best/speakers' } };
  trackStoreClick({ slug: 'jbl-flip-6', placement: 'best' });
  assert.deepEqual(calls, [[
    'event', STORE_CLICK_EVENT,
    { product: 'jbl-flip-6', placement: 'best', page_type: 'best_guide', transport_type: 'beacon' },
  ]]);
});

test('does nothing when analytics is not loaded or throws', () => {
  assert.doesNotThrow(() => trackStoreClick({ slug: 'x', placement: 'card' }));
  globalThis.window = { location: { pathname: '/' } };
  assert.doesNotThrow(() => trackStoreClick({ slug: 'x', placement: 'card' }));
  globalThis.window = { gtag: () => { throw new Error('blocked'); }, location: { pathname: '/' } };
  assert.doesNotThrow(() => trackStoreClick({ slug: 'x', placement: 'card' }));
});
