// Owner videos an editor has checked by hand, by Amazon ASIN.
//   block: never read, counted or cited for this product
//   allow: shows the right model although its text doesn't say so. Always
//          read, and the automatic model check (videoModel.js) is skipped.
// The id is the part after "v=" in the video's address.
export const OWNER_VIDEO_RULES = {
  // Instant Vortex Plus 6-quart with ClearCook and OdorErase
  B096N28SZP: {
    block: [
      { id: 'hOcD0RLLljY', reason: 'shows the older Vortex 4-in-1, without a window' },
      { id: 'Zmg7Tcm-yRs', reason: 'shows the Vortex Plus without a window (B07VHFMZHJ)' },
      { id: '3_yXc_v8ugs', reason: 'shows the Vortex Plus without a window (B07VHFMZHJ)' },
    ],
    allow: [
      { id: 'zns23yaQ9hE', reason: 'tests this model beside two other air fryers' },
      { id: 'q1jYXL0M7Vw', reason: 'shows the window and links to this model' },
    ],
  },
};

export function rulesFor(asin, rules = OWNER_VIDEO_RULES) {
  const r = (asin && rules[asin]) || {};
  return {
    block: new Map((r.block || []).map((v) => [v.id, v.reason])),
    allow: new Map((r.allow || []).map((v) => [v.id, v.reason])),
  };
}

const videoIdOf = (url) => { try { return new URL(url).searchParams.get('v'); } catch { return null; } };

// Owner sources of a verdict that are on its block list.
export function blockedSources(verdict, rules = OWNER_VIDEO_RULES) {
  const { block } = rulesFor(verdict?.amazon?.asin, rules);
  return (verdict?.sources || []).filter((s) => s.type === 'owner' && block.has(videoIdOf(s.url)));
}
