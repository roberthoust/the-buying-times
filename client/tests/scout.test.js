import test from 'node:test';
import assert from 'node:assert/strict';
import { scout } from '../pipeline/scout.js';
import { EXPERT_OUTLETS } from '../pipeline/config.js';

// The search call returns notes; the structuring call returns these reviews.
function fakeClient(reviews) {
  const calls = [];
  return {
    calls,
    beta: {
      messages: {
        stream(params) {
          calls.push(params);
          const structured = Boolean(params.output_config?.format);
          return { finalMessage: async () => ({ model: params.model, stop_reason: 'end_turn', usage: { input_tokens: 2000, output_tokens: 300 }, content: structured ? [] : [{ type: 'text', text: 'notes' }], parsed_output: structured ? { reviews, newerModel: null, note: null } : undefined }) };
        },
      },
    },
  };
}
const allowAll = async () => ({ ok: true, status: 200, text: async () => '' });

test('scout: only established outlets count, once each, and blocked or deal pages never do', async () => {
  const client = fakeClient([
    { url: 'https://www.techradar.com/reviews/thing', outlet: 'TechRadar', title: 'Thing review' },
    { url: 'https://www.techradar.com/reviews/thing-2', outlet: 'TechRadar', title: 'Thing review again' },
    { url: 'https://reviewed.usatoday.com/thing', outlet: 'Reviewed', title: 'Thing review' },
    { url: 'https://www.reviewed.com/thing', outlet: 'Reviewed', title: 'Thing review' },
    { url: 'https://www.tomsguide.com/deals/thing-black-friday', outlet: "Tom's Guide", title: 'Thing on sale for Black Friday' },
    { url: 'https://www.rtings.com/thing', outlet: 'RTINGS', title: 'Thing review' },
    { url: 'https://kitchenblog.example/thing-review', outlet: 'Kitchen Blog', title: 'Thing review' },
  ]);
  const r = await scout('Thing', { client, fetchImpl: allowAll });
  assert.deepEqual(r.reviews.map((x) => x.outlet), ['TechRadar', 'Reviewed']);
  assert.equal(r.ok, false);
  assert.deepEqual(r.otherSites, ['kitchenblog.example']);
  assert.equal(r.notUsed.length, 2);
  // The search is limited to the established outlets.
  assert.deepEqual(client.calls[0].tools[0].allowed_domains, EXPERT_OUTLETS);
});

test('scout: three outlets pass', async () => {
  const client = fakeClient([
    { url: 'https://www.techradar.com/reviews/thing', outlet: 'TechRadar', title: 'Thing review' },
    { url: 'https://www.tomsguide.com/reviews/thing', outlet: "Tom's Guide", title: 'Thing review' },
    { url: 'https://www.techgearlab.com/reviews/thing', outlet: 'TechGearLab', title: 'Thing review' },
  ]);
  const r = await scout('Thing', { client, fetchImpl: allowAll });
  assert.equal(r.ok, true);
  assert.ok(r.costUsd > 0);
});
