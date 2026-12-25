// Owner videos an editor has checked by hand, by Amazon ASIN.
//   block: never read, counted or cited for this product
//   allow: shows the right model although its text doesn't say so. Always
//          read, and the automatic model check (videoModel.js) is skipped.
// The id is the part after "v=" in the video's address.
export const OWNER_VIDEO_RULES = {
  // Shark PowerDetect Cordless
  B0DDZVKVNJ: {
    block: [
      { id: '0uHQZosnnzo', reason: 'reviews the PowerDetect Speed (IA3241), a different vacuum' },
      { id: 'M1qhYWs_BsY', reason: 'compares it with the PowerDetect Speed, so its comments mix owners of both' },
    ],
  },
  // Bose QuietComfort Ultra Headphones (2nd Gen)
  B0FDKR293G: {
    block: [
      { id: 'EcQgJf9Bits', reason: 'reviews the QuietComfort Headphones Gen 2, a different model' },
      { id: '0owNz-UCnew', reason: 'Bose’s own controls overview, not an owner review' },
    ],
  },
  // Ninja Crispi Pro
  B0FLG6D6Z3: {
    block: [
      { id: 'VevelZoN6Cg', reason: 'covers the original Crispi too, so its comments mix owners of both' },
      { id: 'MzQtoZSNtIA', reason: 'compares it with the original Crispi, so its comments mix owners of both' },
    ],
  },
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
