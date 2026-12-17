// Alternatives can point at our own verdict (slug) and at Amazon (asin).
// Both are optional, checked by the schema, and kept when the editor edits
// the alternative's text in /admin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { verdictProblems } from '../src/lib/verdictSchema.js';
import { editableItem, withItem } from '../src/lib/fixes.js';

const load = (slug) => JSON.parse(readFileSync(new URL(`../src/data/verdicts/${slug}.json`, import.meta.url)));
const flip = load('jbl-flip-6');
const charge = flip.alternatives.findIndex((a) => a.name === 'JBL Charge 5');

test('alternatives: slug and asin are optional and checked', () => {
  assert.equal(flip.alternatives[charge].slug, 'jbl-charge-5');
  assert.ok(existsSync(new URL('../src/data/verdicts/jbl-charge-5.json', import.meta.url)));
  assert.deepEqual(verdictProblems(flip, 'jbl-flip-6.json'), []);

  const withAsin = structuredClone(flip);
  withAsin.alternatives[charge].asin = 'B08ABCDEFG';
  assert.deepEqual(verdictProblems(withAsin, 'jbl-flip-6.json'), []);

  withAsin.alternatives[charge].asin = 'not-an-asin';
  assert.match(verdictProblems(withAsin, 'jbl-flip-6.json').join(), /alternatives\.\d+\.asin/);

  const badSlug = structuredClone(flip);
  badSlug.alternatives[charge].slug = 'Bad Slug!';
  assert.match(verdictProblems(badSlug, 'jbl-flip-6.json').join(), /alternatives\.\d+\.slug/);
});

test('alternatives: editing the text in /admin keeps slug and asin', () => {
  const v = structuredClone(flip);
  v.alternatives[charge].asin = 'B08ABCDEFG';
  const path = `alternatives[${charge}]`;
  const item = editableItem(v, path);
  assert.equal(item.label, 'JBL Charge 5');
  const edited = withItem(v, path, { text: 'Bigger and louder, with a power-bank port.', sources: item.sources });
  assert.equal(edited.alternatives[charge].text, 'Bigger and louder, with a power-bank port.');
  assert.equal(edited.alternatives[charge].slug, 'jbl-charge-5');
  assert.equal(edited.alternatives[charge].asin, 'B08ABCDEFG');
});

