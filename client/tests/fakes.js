// Fake Claude, Gemini and HTTP for tests. No network, no API keys, no cost.

const usage = { input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };

export const RESEARCH = {
  productName: 'Acme Speaker 2',
  brand: 'Acme',
  officialImage: { imageUrl: 'https://acme.test/press/speaker-2.jpg', pageUrl: 'https://acme.test/press' },
  category: 'tech',
  subcategory: 'speakers',
  expertReviews: [
    { url: 'https://reviews-a.test/acme', outlet: 'Reviews A', title: 'Acme Speaker 2 review', author: 'Pat Lee', published: '2026-05-01', recommendation: 'recommends', publishedScore: { value: 4, scale: 5 }, pros: ['loud'], cons: ['no aux'], findings: ['18 hours battery'], quote: 'Loud, tough and easy to like.' },
    { url: 'https://reviews-b.test/acme', outlet: 'Reviews B', title: 'Acme 2 tested', author: null, published: null, recommendation: 'highly_recommends', publishedScore: null, pros: ['battery'], cons: [], findings: [], quote: null },
    { url: 'https://reviews-c.test/acme', outlet: 'Reviews C', title: 'Acme 2', author: null, published: null, recommendation: 'recommends_with_reservations', publishedScore: { value: 7, scale: 10 }, pros: [], cons: ['app'], findings: [], quote: null },
    { url: 'https://blocked.test/private/acme', outlet: 'Blocked', title: 'Blocked review', author: null, published: null, recommendation: 'mixed', publishedScore: null, pros: [], cons: [], findings: [], quote: null },
  ],
  specSources: [{ url: 'https://acme.test/speaker-2', outlet: 'Acme', title: 'Acme Speaker 2 specs', specs: [{ label: 'Battery', value: '20 hours' }] }],
  alternatives: [],
};

// Answers each pipeline step by recognizing its system prompt.
// What each review page "says" in the score check: by default exactly what the
// research notes say. Pass scorePages { url: answer } to change one; an answer
// can be an object (sent as JSON text) or a raw string.
const pageAnswer = (url) => {
  const r = RESEARCH.expertReviews.find((x) => x.url === url);
  if (!r) return { pageLoaded: false, publishedScore: null, scoreText: null, recommendation: 'mixed', published: null, author: null };
  const s = r.publishedScore;
  return { pageLoaded: true, publishedScore: s, scoreText: s ? `${s.value}/${s.scale}` : null, recommendation: r.recommendation, published: r.published, author: r.author };
};

export function fakeClaude({ failureChecks = {}, ownerOpinionIds = [], factCheckIssues = [], scorePages = {}, verifyResults = null } = {}) {
  const calls = [];
  const answer = (params) => {
    const sys = params.system;
    if (sys.startsWith('You check one expert product review')) {
      const url = params.messages[0].content.match(/Review page: (\S+)/)[1];
      const a = url in scorePages ? scorePages[url] : pageAnswer(url);
      return { content: [{ type: 'text', text: typeof a === 'string' ? a : `Here is what I found:\n${JSON.stringify(a)}` }], parsed: null };
    }
    if (params.tools) return { content: [{ type: 'text', text: 'Notes with URLs...' }], parsed: null };
    if (sys.startsWith('Turn research notes')) return { parsed: RESEARCH };
    if (sys.startsWith('You classify YouTube comments')) {
      const ids = [...params.messages[0].content.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
      return { parsed: { ownerOpinions: ids.filter((id) => ownerOpinionIds.includes(id)).map((id) => ({ id, sentiment: 'positive', problem: id === ownerOpinionIds[0] ? 'broke' : 'none' })).concat([{ id: 'made-up-id', sentiment: 'positive', problem: 'broke' }]) } };
    }
    if (sys.startsWith('You check whether YouTube comments')) {
      const ids = [...params.messages[0].content.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
      return { parsed: { results: ids.map((id) => ({ id, problem: failureChecks[id] || 'broke' })) } };
    }
    if (sys.startsWith('You analyze reviews')) {
      return { parsed: { ownerPraises: [{ point: 'Battery lasts', commentIds: ownerOpinionIds.slice(0, 2), videoIds: [] }], ownerComplaints: [], ownerProblemsOverTime: [], expertAgreements: [], expertDisagreements: [] } };
    }
    if (sys.startsWith('You write verdict pages')) {
      return {
        parsed: {
          headline: 'A loud speaker reviewers like',
          imageAlt: 'Acme Speaker 2',
          verdict: { summary: 'Reviewers like it for loud sound and long battery life.', bestFor: [{ text: 'Parties', sources: ['e1'] }], skipIf: [{ text: 'You need aux', sources: ['e1'] }] },
          experts: { summary: 'Three reviews recommend it.', points: [{ heading: 'Sound', text: 'Loud for its size.', sources: ['e1', 'e2'] }] },
          owners: { summary: 'Owners mostly praise battery life.', praises: [{ text: 'Battery lasts', sources: ['o1'] }], complaints: [], problemsOverTime: [] },
          disagreements: [],
          specs: [{ label: 'Battery', value: '20 hours', source: 's1' }],
          alternatives: [],
        },
      };
    }
    if (sys.startsWith('You fact-check')) return { parsed: { issues: factCheckIssues, overall: 'Looks fine.' } };
    if (sys.startsWith('You check corrected sentences')) {
      const fixes = JSON.parse(params.messages[0].content.match(/Corrected items: (\[.*?\])\n/s)[1]);
      return { parsed: { results: fixes.map((f) => verifyResults?.[f.path] || { path: f.path, supported: true, why: 'The cited sources say this.' }) } };
    }
    throw new Error(`fake Claude: unknown step: ${sys.slice(0, 40)}`);
  };
  const client = {
    calls,
    beta: {
      messages: {
        stream(params) {
          calls.push(params);
          const a = answer(params);
          return { finalMessage: async () => ({ model: params.model, stop_reason: 'end_turn', usage, content: a.content || [], parsed_output: a.parsed }) };
        },
      },
    },
  };
  return client;
}

export function fakeGemini() {
  return {
    models: {
      generateContent: async () => ({
        text: JSON.stringify({ isOwnerReview: true, ownUnit: 'none', ownershipDuration: '1 year', wouldRecommend: 'yes', praises: ['battery'], complaints: [], problemsOverTime: [] }),
        usageMetadata: { promptTokenCount: 50000, candidatesTokenCount: 400 },
      }),
    },
  };
}

const json = (data, status = 200) => ({ ok: status < 400, status, json: async () => data, text: async () => JSON.stringify(data) });
const text = (body, status = 200) => ({ ok: status < 400, status, text: async () => body, json: async () => JSON.parse(body) });

// A real 800x600 JPEG, made once, for the fake manufacturer press image.
let pressJpeg;
export async function pressImage() {
  if (!pressJpeg) {
    const { Jimp } = await import('jimp');
    pressJpeg = await new Jimp({ width: 800, height: 600, color: 0x3366ccff }).getBuffer('image/jpeg');
  }
  return pressJpeg;
}

// Fake HTTP: robots.txt, YouTube Data API, the press image, and nothing else.
export function fakeFetch({ commentsPerVideo = 12, recalls = [], pages = {} } = {}) {
  return async (url) => {
    const u = new URL(url);
    if (u.pathname === '/robots.txt') return u.hostname === 'blocked.test' ? text('User-agent: *\nDisallow: /private/') : text('', 404);
    if (pages[url]) return { ...text(pages[url]), headers: new Headers({ 'content-type': 'text/html' }) };
    if (u.hostname === 'acme.test' && u.pathname === '/press/speaker-2.jpg') {
      const bytes = await pressImage();
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'image/jpeg', 'content-length': String(bytes.length) }), arrayBuffer: async () => bytes };
    }
    if (u.hostname === 'www.saferproducts.gov') return json(recalls);
    if (u.hostname === 'www.googleapis.com') {
      const kind = u.pathname.split('/').pop();
      if (kind === 'search') return json({ items: [{ id: { videoId: 'vid1' } }, { id: { videoId: 'vid2' } }] });
      if (kind === 'videos') {
        return json({ items: ['vid1', 'vid2'].map((id, i) => ({ id, snippet: { title: i ? 'Acme Speaker 2 unboxing' : 'Acme Speaker 2 one year later', channelTitle: `Channel ${i}`, publishedAt: '2026-01-01T00:00:00Z' }, statistics: { viewCount: '100', commentCount: '50' } })) });
      }
      if (kind === 'commentThreads') {
        const videoId = u.searchParams.get('videoId');
        return json({ items: Array.from({ length: commentsPerVideo }, (_, i) => ({ id: `${videoId}-c${i}`, snippet: { topLevelComment: { snippet: { textDisplay: `comment ${i}`, likeCount: 1, publishedAt: '2026-02-01T00:00:00Z' } } } })) });
      }
    }
    throw new Error(`fake fetch: unexpected ${url}`);
  };
}

// In-memory store with the same methods as pipeline/store.js.
export function memoryStore() {
  const drafts = new Map();
  const published = new Map();
  const draftImages = new Map();
  const images = new Map();
  return {
    kind: 'memory',
    drafts,
    published,
    images,
    async saveDraft(input) {
      const d = structuredClone(input);
      if (d.imageCandidate?.base64) {
        draftImages.set(d.id, Buffer.from(d.imageCandidate.base64, 'base64'));
        delete d.imageCandidate.base64;
      }
      drafts.set(d.id, d);
      return d;
    },
    async getDraftImage(id) { return draftImages.get(id) ?? null; },
    async publishImage(slug, bytes) { images.set(slug, bytes); },
    async getDraft(id) { return structuredClone(drafts.get(id) ?? null); },
    async listDrafts() { return [...drafts.values()]; },
    async publishVerdict(v) { published.set(v.slug, structuredClone(v)); return { where: `memory/${v.slug}` }; },
    async getPublished(slug) { return published.get(slug) ?? null; },
    comparisons: new Map(),
    publishedComparisons: new Map(),
    async saveComparison(d) { this.comparisons.set(d.id, structuredClone(d)); return d; },
    async getComparison(id) { return structuredClone(this.comparisons.get(id) ?? null); },
    async listComparisons() { return [...this.comparisons.values()]; },
    async publishComparison(c) { this.publishedComparisons.set(c.slug, structuredClone(c)); return { where: `memory/${c.slug}` }; },
    async getPublishedComparison(slug) { return this.publishedComparisons.get(slug) ?? null; },
    problemPages: new Map(),
    publishedProblems: new Map(),
    async saveProblems(d) { this.problemPages.set(d.id, structuredClone(d)); return d; },
    async getProblems(id) { return structuredClone(this.problemPages.get(id) ?? null); },
    async listProblems() { return [...this.problemPages.values()]; },
    async publishProblems(p) { this.publishedProblems.set(p.slug, structuredClone(p)); return { where: `memory/${p.slug}` }; },
    async getPublishedProblems(slug) { return this.publishedProblems.get(slug) ?? null; },
    useFits: new Map(),
    publishedUseFits: new Map(),
    async saveUseFit(d) { this.useFits.set(d.id, structuredClone(d)); return d; },
    async getUseFit(id) { return structuredClone(this.useFits.get(id) ?? null); },
    async listUseFits() { return [...this.useFits.values()]; },
    async publishUseFit(f) { this.publishedUseFits.set(f.type, structuredClone(f)); return { where: `memory/${f.type}` }; },
    async getPublishedUseFit(type) { return this.publishedUseFits.get(type) ?? null; },
  };
}
