// Dev-only: serves /api/admin/* from local JSON files so the editor page can
// be previewed without API keys or the drafts repo. Never part of a build.
//   ADMIN_MOCK_DIR=/path/to/drafts npm run admin:preview
// The folder holds <draft-id>.json (and optional <draft-id>.jpg) plus an
// optional queue.json. Changes (approve, reject...) live in memory only.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { ratingChecksFor } from '../src/pages/admin/status.js';
import { approveDraft, dropExpertScore, editItem, editLive, fixItem, mergeSources, rejectDraft, requestRecheck, decideItems, setDraftPhotoUpload } from '../pipeline/review.js';
import { putOnHold, releaseHold } from '../pipeline/hold.js';
import { approveProblems, rejectProblems } from '../pipeline/problems.js';
import { PAGE_KINDS, pagesBrokenBy, planUpdate } from '../pipeline/dependents.js';

// This checkout's own pages stand in for the live site.
const DATA = new URL('../src/data/', import.meta.url);
const PAGE_DIRS = { comparison: 'comparisons/', problems: 'problems/', usefit: 'useFit/' };
const sitePages = () => PAGE_KINDS.flatMap((kind) => {
  const at = new URL(PAGE_DIRS[kind], DATA);
  return (existsSync(at) ? readdirSync(at) : []).filter((n) => n.endsWith('.json')).map((n) => ({ kind, slug: n.slice(0, -5), data: JSON.parse(readFileSync(new URL(n, at), 'utf8')) }));
});
const siteVerdict = (slug) => {
  const at = new URL(`verdicts/${slug}.json`, DATA);
  return existsSync(at) ? JSON.parse(readFileSync(at, 'utf8')) : null;
};

export function adminMock(dir) {
  const drafts = new Map();
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.json') && n !== 'queue.json')) {
    const d = JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
    drafts.set(d.id, d);
  }
  const published = new Map();
  const live = new Set(); // slugs put live in this preview
  let lastPutLive = null;
  const plan = () => {
    const waiting = [...published.values()].filter((v) => !live.has(v.slug)).map((v) => ({ kind: 'verdict', slug: v.slug, data: v }));
    const { go, held } = planUpdate({ waiting, liveVerdicts: new Map(waiting.map((w) => [w.slug, siteVerdict(w.slug)])), livePages: sitePages(), onHold: new Map(waiting.flatMap((w) => { const d = [...drafts.values()].find((x) => x.verdict.slug === w.slug && x.status === 'approved' && x.hold); return d ? [[`verdict:${w.slug}`, d.hold.reason]] : []; })) });
    return { go: go.map(({ kind, slug }) => ({ kind, slug })), held };
  };
  const withBreaks = (d) => ({ ...d, breaks: d.status === 'pending' ? pagesBrokenBy(siteVerdict(d.verdict.slug), d.verdict, sitePages()) : [] });
  const uploaded = new Map(); // photos uploaded in the preview, by draft id
  // Optional comparison drafts: <dir>/comparisons/*.json
  const comparisonDir = path.join(dir, 'comparisons');
  const comparisons = existsSync(comparisonDir) ? readdirSync(comparisonDir).filter((n) => n.endsWith('.json')).map((n) => JSON.parse(readFileSync(path.join(comparisonDir, n), 'utf8'))) : [];
  const problemsDir = path.join(dir, 'problems');
  const problems = new Map((existsSync(problemsDir) ? readdirSync(problemsDir).filter((n) => n.endsWith('.json')) : []).map((n) => JSON.parse(readFileSync(path.join(problemsDir, n), 'utf8'))).map((d) => [d.id, d]));
  let queue = existsSync(path.join(dir, 'queue.json')) ? JSON.parse(readFileSync(path.join(dir, 'queue.json'), 'utf8')) : [];
  const summary = (d) => ({
    id: d.id, status: d.status, createdAt: d.createdAt, productName: d.verdict.productName, slug: d.verdict.slug, gate: d.gate,
    factCheckErrors: (d.factCheck?.issues || []).filter((i) => i.severity === 'error').length, costUsd: d.cost?.totalUsd ?? null,
    hold: d.hold || null, brand: d.verdict.brand, headline: d.verdict.headline || null, image: d.verdict.image || null,
    hasImageCandidate: Boolean(d.imageCandidate), hasLocalImage: Boolean(d.hasLocalImage), photoSetAt: d.photoSetAt || null, approvedAt: d.approvedAt || null, supersededBy: d.supersededBy || null, editOf: d.editOf || null, ratingChecks: ratingChecksFor(d), stoppedReason: d.stoppedReason || null, stoppedAt: d.stoppedAt || null, product: d.product || null,
  });
  const json = (res, code, body) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };
  const readBody = (req) => new Promise((ok) => { let b = ''; req.on('data', (c) => { b += c; }); req.on('end', () => ok(b ? JSON.parse(b) : {})); });

  return {
    name: 'admin-mock',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url.startsWith('/api/admin/')) return next();
        const url = new URL(req.url, 'http://x');
        const q = Object.fromEntries(url.searchParams);
        if (url.pathname === '/api/admin/session') return json(res, 200, { signedIn: true });
        if (url.pathname === '/api/admin/queue') {
          if (req.method === 'DELETE') { const ids = String(q.id || '').split(','); const before = queue.length; queue = queue.filter((i) => !ids.includes(i.id)); return json(res, 200, { ok: true, removed: before - queue.length }); }
          if (req.method === 'POST') { const b = await readBody(req); if (b.action === 'scout') return json(res, 200, /air fryer/i.test(b.name) ? { name: b.name, ok: false, needed: 3, reviews: [{ outlet: 'TechRadar', url: 'https://www.techradar.com/reviews/x', title: 'Review' }], notUsed: [], otherSites: ['someblog.com'], newerModel: 'Ninja Pro 4-in-1', note: 'Replaced by a newer model.', costUsd: 0.04 } : { name: b.name, ok: true, needed: 3, reviews: [{ outlet: 'TechRadar', url: 'https://www.techradar.com/reviews/x', title: 'Review' }, { outlet: "Tom's Guide", url: 'https://www.tomsguide.com/x', title: 'Review' }, { outlet: 'TechGearLab', url: 'https://www.techgearlab.com/x', title: 'Review' }], notUsed: [], otherSites: [], newerModel: null, note: null, costUsd: 0.04 }); const item = { id: String(Date.now()), ...b, status: 'queued', addedAt: new Date().toISOString() }; queue.push(item); return json(res, 200, item); }
          return json(res, 200, { queue });
        }
        if (url.pathname === '/api/admin/drafts') {
          if (q.id && q.image) {
            if (uploaded.has(q.id)) { res.setHeader('Content-Type', 'image/jpeg'); return res.end(uploaded.get(q.id)); }
            const file = path.join(dir, `${q.id}.jpg`);
            if (!existsSync(file)) return json(res, 404, { error: 'No photo' });
            res.setHeader('Content-Type', 'image/jpeg');
            return res.end(readFileSync(file));
          }
          if (q.id) return drafts.has(q.id) ? json(res, 200, withBreaks(drafts.get(q.id))) : json(res, 404, { error: 'Draft not found' });
          if (req.method === 'POST') {
            const b = await readBody(req);
            const d = drafts.get(b.id);
            if (!d) return json(res, 404, { error: 'Draft not found' });
            if (b.action === 'edit') d.verdict = b.verdict;
            // The real approve and reject rules; "published" pages and photos stay in memory.
            const store = {
              getDraft: async (x) => structuredClone(drafts.get(x)), saveDraft: async (x) => { const { base64, ...candidate } = x.imageCandidate || {}; if (base64) uploaded.set(x.id, Buffer.from(base64, 'base64')); drafts.set(x.id, structuredClone(x.imageCandidate ? { ...x, imageCandidate: candidate } : x)); return structuredClone(drafts.get(x.id)); }, listDrafts: async () => [...drafts.values()],
              listOutbox: async () => [...published.keys()].filter((s) => !live.has(s)).map((s) => ({ kind: 'verdict', slug: s })), getPublished: async (slug) => published.get(slug) || null, publishVerdict: async (v) => { published.set(v.slug, v); return { where: `preview:${v.slug}` }; },
              getDraftImage: async (x) => uploaded.get(x) || (existsSync(path.join(dir, `${x}.jpg`)) ? readFileSync(path.join(dir, `${x}.jpg`)) : null), publishImage: async () => {},
            };
            try {
              if (b.action === 'approve') return json(res, 200, await approveDraft(store, b.id, { confirmFactCheck: b.confirmFactCheck === true, useImage: b.useImage === true }));
              if (b.action === 'reject') return json(res, 200, await rejectDraft(store, b.id, { reason: b.reason }));
              if (b.action === 'hold') return json(res, 200, await putOnHold(store, 'verdict', b.id, { reason: b.reason }));
              if (b.action === 'release') return json(res, 200, await releaseHold(store, 'verdict', b.id));
              if (b.action === 'dropScore') return json(res, 200, await dropExpertScore(store, b.id, { url: b.url, outlet: b.outlet, recommendation: b.recommendation || null }));
              if (b.action === 'editLive') return json(res, 200, await editLive(store, b.id));
              if (b.action === 'editItem') return json(res, 200, await editItem(store, b.id, b));
              if (b.action === 'fixItem') return json(res, 200, await fixItem(store, b.id, b));
              if (b.action === 'mergeSources') return json(res, 200, await mergeSources(store, b.id));
              if (b.action === 'decide') return json(res, 200, await decideItems(store, b.id, b.decisions));
              if (b.action === 'recheck') return json(res, 200, await requestRecheck(store, b.id));
              if (b.action === 'photoUpload') return json(res, 200, await setDraftPhotoUpload(store, b.id, b.data, { pageUrl: b.pageUrl }));
            } catch (err) {
              return json(res, err.status || 500, { error: err.message });
            }
            if (b.action === 'photo') return json(res, 422, { error: 'Adding photos is not available in preview mode.' });
            return json(res, 200, d);
          }
          return json(res, 200, { store: 'mock', drafts: [...drafts.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(summary), linkReport: null });
        }
        // Approved pages wait here until "Put live now" (in memory only).
        if (url.pathname === '/api/admin/put-live') {
          if (req.method === 'POST') {
            const { go: items, held } = plan();
            items.forEach((i) => live.add(i.slug));
            lastPutLive = { committed: items.length > 0, items, held, at: new Date().toISOString() };
            return json(res, 200, lastPutLive);
          }
          return json(res, 200, { store: 'mock', waiting: plan().go, held: plan().held, last: lastPutLive });
        }
        // Optional problems pages: <dir>/problems/*.json (in memory only).
        if (url.pathname === '/api/admin/problems') {
          if (req.method !== 'POST') return json(res, 200, { problems: [...problems.values()] });
          const b = await readBody(req);
          const store = {
            getProblems: async (x) => structuredClone(problems.get(x)), saveProblems: async (x) => { problems.set(x.id, x); }, listOutbox: async () => [],
            getPublished: async (slug) => siteVerdict(slug), getPublishedProblems: async () => null, publishProblems: async () => {},
          };
          try {
            const run = { approve: () => approveProblems(store, b.id), reject: () => rejectProblems(store, b.id, b), hold: () => putOnHold(store, 'problems', b.id, b), release: () => releaseHold(store, 'problems', b.id) }[b.action];
            return json(res, 200, await run());
          } catch (err) {
            return json(res, err.status || 500, { error: err.message });
          }
        }
        if (url.pathname === '/api/admin/comparisons') {
          if (req.method === 'POST') {
            const b = await readBody(req);
            const d = comparisons.find((x) => x.id === b.id);
            if (!d) return json(res, 404, { error: 'Comparison not found' });
            d.status = b.action === 'approve' ? 'approved' : 'rejected';
            if (d.status === 'approved') d.approvedAt = new Date().toISOString();
            return json(res, 200, d);
          }
          return json(res, 200, { comparisons });
        }
        return json(res, 404, { error: 'Not in preview mode' });
      });
    },
  };
}
