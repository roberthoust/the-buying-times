// Where drafts live and how an approved verdict gets published.
//
// With GITHUB_TOKEN set (Vercel and normally on your computer too):
//   drafts  -> private repo DRAFTS_REPO, file drafts/<id>.json
//   publish -> the approved file (verdict, photo, comparison, problems page)
//              waits in DRAFTS_REPO outbox/. putLive() then commits everything
//              waiting to SITE_REPO main in ONE commit, which is one Vercel
//              deploy. It runs from the "Put live now" button in /admin and
//              from the daily cron (api/cron/put-live.js). Each commit to main
//              is a deploy, and the free Vercel plan allows 100 a day.
//              A rebuilt verdict that would break the citations of a live page
//              is held back in the outbox until that page is rewritten
//              (dependents.js); everything else still goes live.
// Without GITHUB_TOKEN (local testing): drafts go to client/.drafts/ and
// publishing writes the verdict file into this folder; you commit it yourself.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGE_KINDS, pagesBrokenBy, planUpdate } from './dependents.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOCAL_DRAFTS = path.join(ROOT, '.drafts');
const LOCAL_VERDICTS = path.join(ROOT, 'src', 'data', 'verdicts');
const VERDICT_PATH = (slug) => `client/src/data/verdicts/${slug}.json`;
const LOCAL_COMPARISONS = path.join(ROOT, 'src', 'data', 'comparisons');
const COMPARISON_PATH = (slug) => `client/src/data/comparisons/${slug}.json`;
const LOCAL_PROBLEMS = path.join(ROOT, 'src', 'data', 'problems');
const PROBLEMS_PATH = (slug) => `client/src/data/problems/${slug}.json`;
const LOCAL_USEFIT = path.join(ROOT, 'src', 'data', 'useFit');
const USEFIT_PATH = (type) => `client/src/data/useFit/${type}.json`;

// What can wait in the outbox, and where each kind goes on the site.
export const OUTBOX_KINDS = {
  verdict: { ext: 'json', sitePath: VERDICT_PATH, label: 'verdict' },
  photo: { ext: 'jpg', sitePath: (slug) => `client/public/images/reviews/${slug}/cover.jpg`, label: 'photo' },
  comparison: { ext: 'json', sitePath: COMPARISON_PATH, label: 'comparison' },
  problems: { ext: 'json', sitePath: PROBLEMS_PATH, label: 'problems page' },
  usefit: { ext: 'json', sitePath: USEFIT_PATH, label: 'best-for ranking' },
};
const outboxName = (kind, slug) => `${kind}.${slug}.${OUTBOX_KINDS[kind].ext}`;
export function parseOutboxName(name) {
  const m = name.match(/^([a-z]+)\.([a-z0-9-]+)\.(json|jpg)$/);
  if (!m || !OUTBOX_KINDS[m[1]] || OUTBOX_KINDS[m[1]].ext !== m[3]) return null;
  return { kind: m[1], slug: m[2] };
}

// "Put live: 2 verdicts, 1 photo" and one line per item.
export function putLiveMessage(items) {
  const counts = {};
  for (const i of items) counts[i.kind] = (counts[i.kind] || 0) + 1;
  const parts = Object.entries(counts).map(([k, n]) => `${n} ${OUTBOX_KINDS[k].label}${n === 1 ? '' : 's'}`);
  return `Put live: ${parts.join(', ')}\n\n${items.map((i) => `- ${OUTBOX_KINDS[i.kind].label}: ${i.slug}`).join('\n')}\n`;
}

const SAFE_ID = /^[a-z0-9-]+$/;
const checkId = (id) => {
  if (!SAFE_ID.test(id)) throw new Error(`Bad id: ${id}`);
  return id;
};

const env = () => ({
  token: process.env.GITHUB_TOKEN,
  draftsRepo: process.env.DRAFTS_REPO || 'roberthoust/buying-verdict-drafts',
  siteRepo: process.env.SITE_REPO || 'roberthoust/the-buying-times',
  branch: process.env.SITE_BRANCH || 'main',
});

const toJson = (data) => `${JSON.stringify(data, null, 2)}\n`;
const readJson = (file) => readFile(file, 'utf8').then(JSON.parse, () => null);

async function gh(method, url, body, fetchImpl) {
  const res = await fetchImpl(`https://api.github.com${url}`, {
    method,
    headers: {
      Authorization: `Bearer ${env().token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'buying-verdict-pipeline',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 404) return null;
  if (!res.ok) throw Object.assign(new Error(`GitHub ${method} ${url} failed: ${res.status} ${await res.text()}`), { githubStatus: res.status });
  return res.json();
}

// GitHub refuses a write whose sha isn't the file's latest (409, sometimes 422):
// someone else saved it in between, or a read right after a save still returned
// the old version. Such writes are tried again from a fresh read.
export const isShaConflict = (err) => err?.githubStatus === 409 || (err?.githubStatus === 422 && /sha/i.test(err.message));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
export async function withShaRetry(attempt, { tries = 8, wait = (n) => Math.min(150 * 2 ** n, 1500) + Math.random() * 250 } = {}) {
  for (let n = 0; ; n++) {
    try {
      return await attempt(n);
    } catch (err) {
      if (!isShaConflict(err) || n >= tries - 1) throw err;
      await pause(wait(n));
    }
  }
}

async function ghPutRaw(repo, filePath, bytes, message, fetchImpl, branch) {
  return withShaRetry(async () => {
    const existing = await gh('GET', `/repos/${repo}/contents/${filePath}${branch ? `?ref=${branch}` : ''}`, null, fetchImpl);
    return gh('PUT', `/repos/${repo}/contents/${filePath}`, {
      message,
      content: Buffer.from(bytes).toString('base64'),
      ...(existing ? { sha: existing.sha } : {}),
      ...(branch ? { branch } : {}),
    }, fetchImpl);
  });
}

async function ghGetRaw(repo, filePath, fetchImpl) {
  const res = await fetchImpl(`https://api.github.com/repos/${repo}/contents/${filePath}`, {
    headers: { Authorization: `Bearer ${env().token}`, Accept: 'application/vnd.github.raw', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'buying-verdict-pipeline' },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub GET ${filePath} failed: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

// A new draft may carry its photo as base64; it is stored as its own file so
// the draft JSON stays small. Returns the draft without the bytes.
function splitImage(draft) {
  if (!draft.imageCandidate?.base64) return { draft, bytes: null };
  const { base64, ...meta } = draft.imageCandidate;
  return { draft: { ...draft, imageCandidate: { ...meta, file: `${draft.id}.jpg` } }, bytes: Buffer.from(base64, 'base64') };
}

async function ghGetFile(repo, filePath, fetchImpl, ref) {
  const file = await gh('GET', `/repos/${repo}/contents/${filePath}${ref ? `?ref=${ref}` : ''}`, null, fetchImpl);
  if (!file) return null;
  return { sha: file.sha, data: JSON.parse(Buffer.from(file.content, 'base64').toString('utf8')) };
}

async function ghPutFile(repo, filePath, data, message, fetchImpl, branch) {
  return withShaRetry(async () => {
    const existing = await gh('GET', `/repos/${repo}/contents/${filePath}${branch ? `?ref=${branch}` : ''}`, null, fetchImpl);
    return gh('PUT', `/repos/${repo}/contents/${filePath}`, {
      message,
      content: Buffer.from(toJson(data)).toString('base64'),
      ...(existing ? { sha: existing.sha } : {}),
      ...(branch ? { branch } : {}),
    }, fetchImpl);
  });
}

// Read the file, apply `change` to its data, and save against that exact
// version. If it changed in between, read it again and re-apply the change,
// so two edits at once both land instead of one failing or undoing the other.
async function ghUpdateFile(repo, filePath, change, message, fetchImpl, empty) {
  return withShaRetry(async () => {
    const file = await ghGetFile(repo, filePath, fetchImpl);
    const next = await change(structuredClone(file?.data ?? empty));
    await gh('PUT', `/repos/${repo}/contents/${filePath}`, {
      message,
      content: Buffer.from(toJson(next)).toString('base64'),
      ...(file ? { sha: file.sha } : {}),
    }, fetchImpl);
    return next;
  });
}

export function createStore({ fetchImpl = fetch } = {}) {
  const { token, draftsRepo, siteRepo, branch } = env();
  if (!token && process.env.VERCEL) {
    throw Object.assign(new Error('GITHUB_TOKEN is not set in Vercel, so drafts cannot be read or published.'), { status: 500 });
  }

  if (token) {
    const stage = (kind, slug, data, message) => ghPutFile(draftsRepo, `outbox/${outboxName(kind, checkId(slug))}`, data, message, fetchImpl);
    const waitingOrLive = async (kind, slug) => {
      const waiting = await ghGetFile(draftsRepo, `outbox/${outboxName(kind, checkId(slug))}`, fetchImpl);
      if (waiting) return waiting.data;
      return (await ghGetFile(siteRepo, OUTBOX_KINDS[kind].sitePath(slug), fetchImpl, branch))?.data || null;
    };
    return {
      kind: 'github',
      async saveDraft(input) {
        const { draft, bytes } = splitImage(input);
        if (bytes) await ghPutRaw(draftsRepo, `drafts/${checkId(draft.id)}.jpg`, bytes, `Draft photo: ${draft.verdict.productName}`, fetchImpl);
        await ghPutFile(draftsRepo, `drafts/${checkId(draft.id)}.json`, draft, `Draft: ${draft.verdict.productName} (${draft.status})`, fetchImpl);
        return draft;
      },
      async getDraftImage(id) {
        return ghGetRaw(draftsRepo, `drafts/${checkId(id)}.jpg`, fetchImpl);
      },
      async publishImage(slug, bytes) {
        await ghPutRaw(draftsRepo, `outbox/${outboxName('photo', checkId(slug))}`, bytes, `Approved photo: ${slug}`, fetchImpl);
      },
      async getDraft(id) {
        return (await ghGetFile(draftsRepo, `drafts/${checkId(id)}.json`, fetchImpl))?.data || null;
      },
      async listDrafts() {
        const files = (await gh('GET', `/repos/${draftsRepo}/contents/drafts`, null, fetchImpl)) || [];
        const drafts = await Promise.all(files.filter((f) => f.name.endsWith('.json')).map((f) => this.getDraft(f.name.slice(0, -5))));
        return drafts.filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      },
      async publishVerdict(verdict) {
        await stage('verdict', verdict.slug, verdict, `Approved verdict: ${verdict.productName}`);
        return { where: `${siteRepo}@${branch}/${VERDICT_PATH(verdict.slug)}`, waiting: true };
      },
      // What the site will show after the next put-live: the approved
      // version if one is waiting, else what is live now.
      async getPublished(slug) {
        return waitingOrLive('verdict', slug);
      },
      async saveReport(report) {
        await ghPutFile(draftsRepo, 'reports/link-check.json', report, `Link check ${report.checkedAt.slice(0, 10)}`, fetchImpl);
      },
      async getReport() {
        return (await ghGetFile(draftsRepo, 'reports/link-check.json', fetchImpl))?.data || null;
      },
      // Comparison articles: drafts in the drafts repo under comparisons/,
      // published ones in client/src/data/comparisons/ on the site.
      async saveComparison(draft) {
        await ghPutFile(draftsRepo, `comparisons/${checkId(draft.id)}.json`, draft, `Comparison: ${draft.comparison.slug} (${draft.status})`, fetchImpl);
        return draft;
      },
      async getComparison(id) {
        return (await ghGetFile(draftsRepo, `comparisons/${checkId(id)}.json`, fetchImpl))?.data || null;
      },
      async listComparisons() {
        const files = (await gh('GET', `/repos/${draftsRepo}/contents/comparisons`, null, fetchImpl)) || [];
        const all = await Promise.all(files.filter((f) => f.name.endsWith('.json')).map((f) => this.getComparison(f.name.slice(0, -5))));
        return all.filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      },
      async publishComparison(c) {
        await stage('comparison', c.slug, c, `Approved comparison: ${c.slug}`);
        return { where: `${siteRepo}@${branch}/${COMPARISON_PATH(c.slug)}`, waiting: true };
      },
      async getPublishedComparison(slug) {
        return waitingOrLive('comparison', slug);
      },
      // "Common problems" articles: drafts in the drafts repo under problems/,
      // published ones in client/src/data/problems/ on the site.
      async saveProblems(draft) {
        await ghPutFile(draftsRepo, `problems/${checkId(draft.id)}.json`, draft, `Problems page: ${draft.problems.slug} (${draft.status})`, fetchImpl);
        return draft;
      },
      async getProblems(id) {
        return (await ghGetFile(draftsRepo, `problems/${checkId(id)}.json`, fetchImpl))?.data || null;
      },
      async listProblems() {
        const files = (await gh('GET', `/repos/${draftsRepo}/contents/problems`, null, fetchImpl)) || [];
        const all = await Promise.all(files.filter((f) => f.name.endsWith('.json')).map((f) => this.getProblems(f.name.slice(0, -5))));
        return all.filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      },
      async publishProblems(p) {
        await stage('problems', p.slug, p, `Approved problems page: ${p.slug}`);
        return { where: `${siteRepo}@${branch}/${PROBLEMS_PATH(p.slug)}`, waiting: true };
      },
      async getPublishedProblems(slug) {
        return waitingOrLive('problems', slug);
      },
      // AI rankings of how well each product fits each use, one per product
      // type: drafts under usefit/, published in client/src/data/useFit/.
      async saveUseFit(draft) {
        await ghPutFile(draftsRepo, `usefit/${checkId(draft.id)}.json`, draft, `Best-for ranking: ${draft.useFit.type} (${draft.status})`, fetchImpl);
        return draft;
      },
      async getUseFit(id) {
        return (await ghGetFile(draftsRepo, `usefit/${checkId(id)}.json`, fetchImpl))?.data || null;
      },
      async listUseFits() {
        const files = (await gh('GET', `/repos/${draftsRepo}/contents/usefit`, null, fetchImpl)) || [];
        const all = await Promise.all(files.filter((f) => f.name.endsWith('.json')).map((f) => this.getUseFit(f.name.slice(0, -5))));
        return all.filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      },
      async publishUseFit(f) {
        await stage('usefit', f.type, f, `Approved best-for ranking: ${f.type}`);
        return { where: `${siteRepo}@${branch}/${USEFIT_PATH(f.type)}`, waiting: true };
      },
      async getPublishedUseFit(type) {
        return waitingOrLive('usefit', type);
      },
      // Approved files waiting to go live: [{ kind, slug, name, sha }].
      async listOutbox() {
        const files = (await gh('GET', `/repos/${draftsRepo}/contents/outbox`, null, fetchImpl)) || [];
        return files.map((f) => ({ ...parseOutboxName(f.name), name: f.name, sha: f.sha })).filter((f) => f.kind);
      },
      // Every page on the site that cites verdicts: [{ kind, slug, data }].
      async listSitePages() {
        const pages = await Promise.all(PAGE_KINDS.map(async (kind) => {
          const dir = path.posix.dirname(OUTBOX_KINDS[kind].sitePath('x'));
          const files = (await gh('GET', `/repos/${siteRepo}/contents/${dir}?ref=${branch}`, null, fetchImpl)) || [];
          return Promise.all(files.filter((f) => f.name.endsWith('.json')).map(async (f) => ({
            kind, slug: f.name.slice(0, -5), data: (await ghGetFile(siteRepo, `${dir}/${f.name}`, fetchImpl, branch)).data,
          })));
        }));
        return pages.flat();
      },
      // Reasons for the waiting items the editor put on hold (hold.js), as
      // "kind:slug" -> reason. The hold is on the draft the waiting file came
      // from: the last one approved for that product.
      async holdsOn(items) {
        const holds = new Map();
        for (const [kind, dir] of [['verdict', 'drafts'], ['problems', 'problems']]) {
          const slugs = items.filter((i) => i.kind === kind).map((i) => i.slug);
          if (!slugs.length) continue;
          const files = (await gh('GET', `/repos/${draftsRepo}/contents/${dir}`, null, fetchImpl)) || [];
          await Promise.all(slugs.map(async (slug) => {
            const own = files.filter((f) => new RegExp(`^${slug}-(edit-)?\\d{12}\\.json$`).test(f.name));
            const drafts = await Promise.all(own.map(async (f) => (await ghGetFile(draftsRepo, `${dir}/${f.name}`, fetchImpl))?.data));
            const last = drafts.filter((d) => d?.status === 'approved').sort((a, b) => b.approvedAt.localeCompare(a.approvedAt))[0];
            if (last?.hold) holds.set(`${kind}:${slug}`, last.hold.reason);
          }));
        }
        return holds;
      },
      // What the next update puts live and what it holds back (dependents.js).
      async planPutLive() {
        const items = await this.listOutbox();
        if (!items.some((i) => ['verdict', 'problems'].includes(i.kind))) return { go: items, held: [] };
        const onHold = await this.holdsOn(items);
        const waiting = await Promise.all(items.map(async (i) => {
          if (i.kind === 'photo') return i;
          const blob = await gh('GET', `/repos/${draftsRepo}/git/blobs/${i.sha}`, null, fetchImpl);
          return { ...i, data: JSON.parse(Buffer.from(blob.content, 'base64').toString('utf8')) };
        }));
        const slugs = waiting.filter((w) => w.kind === 'verdict').map((w) => w.slug);
        const live = await Promise.all(slugs.map(async (slug) => [slug, (await ghGetFile(siteRepo, VERDICT_PATH(slug), fetchImpl, branch))?.data || null]));
        return planUpdate({ waiting, liveVerdicts: new Map(live), livePages: slugs.length ? await this.listSitePages() : [], onHold });
      },
      // For a draft of a verdict: the live pages it would break (shown in
      // /admin), and the approved pages still waiting that it would break.
      async pagesBrokenBy(verdict) {
        const live = (await ghGetFile(siteRepo, VERDICT_PATH(checkId(verdict.slug)), fetchImpl, branch))?.data || null;
        const outbox = await this.listOutbox();
        const waiting = await Promise.all(outbox.filter((i) => PAGE_KINDS.includes(i.kind)).map(async (i) => ({
          ...i, data: (await ghGetFile(draftsRepo, `outbox/${i.name}`, fetchImpl))?.data || {},
        })));
        return {
          live: live ? pagesBrokenBy(live, verdict, await this.listSitePages()) : [],
          waiting: pagesBrokenBy(await this.getPublished(verdict.slug), verdict, waiting),
        };
      },
      // Commit everything waiting to the site in one commit (one deploy),
      // except what planPutLive holds back.
      async putLive({ now = new Date() } = {}) {
        const { go: items, held } = await this.planPutLive();
        if (!items.length) return { committed: false, items: [], held };
        // Copy each file's bytes into the site repo.
        const tree = await Promise.all(items.map(async (i) => {
          const blob = await gh('GET', `/repos/${draftsRepo}/git/blobs/${i.sha}`, null, fetchImpl);
          const made = await gh('POST', `/repos/${siteRepo}/git/blobs`, { content: blob.content.replace(/\n/g, ''), encoding: 'base64' }, fetchImpl);
          return { path: OUTBOX_KINDS[i.kind].sitePath(i.slug), mode: '100644', type: 'blob', sha: made.sha };
        }));
        // One commit on top of main. If main moved in between (a merge), build it again on the new tip.
        let commit = null;
        for (let n = 0; ; n++) {
          const head = await gh('GET', `/repos/${siteRepo}/git/ref/heads/${branch}`, null, fetchImpl);
          const parent = await gh('GET', `/repos/${siteRepo}/git/commits/${head.object.sha}`, null, fetchImpl);
          const newTree = await gh('POST', `/repos/${siteRepo}/git/trees`, { base_tree: parent.tree.sha, tree }, fetchImpl);
          if (newTree.sha === parent.tree.sha) break; // already live: nothing to commit
          commit = await gh('POST', `/repos/${siteRepo}/git/commits`, { message: putLiveMessage(items), tree: newTree.sha, parents: [head.object.sha] }, fetchImpl);
          try {
            await gh('PATCH', `/repos/${siteRepo}/git/refs/heads/${branch}`, { sha: commit.sha, force: false }, fetchImpl);
            break;
          } catch (err) {
            if (err.githubStatus !== 422 || n >= 4) throw err;
            commit = null;
            await pause(300 * (n + 1));
          }
        }
        // Empty the outbox. A file approved again while this ran has a new sha:
        // GitHub refuses to delete it (409), so it waits for the next put-live.
        for (const i of items) {
          try {
            await gh('DELETE', `/repos/${draftsRepo}/contents/outbox/${i.name}`, { message: `Live: ${i.name}`, sha: i.sha }, fetchImpl);
          } catch (err) {
            if (!isShaConflict(err)) throw err;
          }
        }
        const result = { committed: Boolean(commit), commit: commit?.sha || null, items: items.map(({ kind, slug }) => ({ kind, slug })), held, at: now.toISOString() };
        await ghPutFile(draftsRepo, 'reports/put-live.json', result, 'Put-live report', fetchImpl);
        return result;
      },
      async getPutLiveReport() {
        return (await ghGetFile(draftsRepo, 'reports/put-live.json', fetchImpl))?.data || null;
      },
      async getQueue() {
        return (await ghGetFile(draftsRepo, 'queue.json', fetchImpl))?.data || [];
      },
      async saveQueue(queue) {
        await ghPutFile(draftsRepo, 'queue.json', queue, 'Update research queue', fetchImpl);
      },
      async updateQueue(change) {
        return ghUpdateFile(draftsRepo, 'queue.json', change, 'Update research queue', fetchImpl, []);
      },
    };
  }

  return {
    kind: 'local',
    async saveDraft(input) {
      const { draft, bytes } = splitImage(input);
      await mkdir(LOCAL_DRAFTS, { recursive: true });
      if (bytes) await writeFile(path.join(LOCAL_DRAFTS, `${checkId(draft.id)}.jpg`), bytes);
      await writeFile(path.join(LOCAL_DRAFTS, `${checkId(draft.id)}.json`), toJson(draft));
      return draft;
    },
    async getDraftImage(id) {
      return readFile(path.join(LOCAL_DRAFTS, `${checkId(id)}.jpg`)).catch(() => null);
    },
    async publishImage(slug, bytes) {
      const dir = path.join(ROOT, 'public', 'images', 'reviews', checkId(slug));
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, 'cover.jpg'), bytes);
    },
    async getDraft(id) {
      try {
        return JSON.parse(await readFile(path.join(LOCAL_DRAFTS, `${checkId(id)}.json`), 'utf8'));
      } catch {
        return null;
      }
    },
    async listDrafts() {
      const names = await readdir(LOCAL_DRAFTS).catch(() => []);
      const drafts = await Promise.all(names.filter((n) => n.endsWith('.json')).map((n) => this.getDraft(n.slice(0, -5))));
      return drafts.filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async publishVerdict(verdict) {
      const file = path.join(LOCAL_VERDICTS, `${checkId(verdict.slug)}.json`);
      await writeFile(file, toJson(verdict));
      return { where: file };
    },
    async getPublished(slug) {
      try {
        return JSON.parse(await readFile(path.join(LOCAL_VERDICTS, `${checkId(slug)}.json`), 'utf8'));
      } catch {
        return null;
      }
    },
    async saveReport(report) {
      await mkdir(LOCAL_DRAFTS, { recursive: true });
      await writeFile(path.join(LOCAL_DRAFTS, 'link-check.report'), toJson(report));
    },
    async getReport() {
      try {
        return JSON.parse(await readFile(path.join(LOCAL_DRAFTS, 'link-check.report'), 'utf8'));
      } catch {
        return null;
      }
    },
    async saveComparison(draft) {
      await mkdir(path.join(LOCAL_DRAFTS, 'comparisons'), { recursive: true });
      await writeFile(path.join(LOCAL_DRAFTS, 'comparisons', `${checkId(draft.id)}.json`), toJson(draft));
      return draft;
    },
    async getComparison(id) {
      return readJson(path.join(LOCAL_DRAFTS, 'comparisons', `${checkId(id)}.json`));
    },
    async listComparisons() {
      const names = await readdir(path.join(LOCAL_DRAFTS, 'comparisons')).catch(() => []);
      const all = await Promise.all(names.filter((n) => n.endsWith('.json')).map((n) => this.getComparison(n.slice(0, -5))));
      return all.filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async publishComparison(c) {
      await mkdir(LOCAL_COMPARISONS, { recursive: true });
      const file = path.join(LOCAL_COMPARISONS, `${checkId(c.slug)}.json`);
      await writeFile(file, toJson(c));
      return { where: file };
    },
    async getPublishedComparison(slug) {
      return readJson(path.join(LOCAL_COMPARISONS, `${checkId(slug)}.json`));
    },
    async saveProblems(draft) {
      await mkdir(path.join(LOCAL_DRAFTS, 'problems'), { recursive: true });
      await writeFile(path.join(LOCAL_DRAFTS, 'problems', `${checkId(draft.id)}.json`), toJson(draft));
      return draft;
    },
    async getProblems(id) {
      return readJson(path.join(LOCAL_DRAFTS, 'problems', `${checkId(id)}.json`));
    },
    async listProblems() {
      const names = await readdir(path.join(LOCAL_DRAFTS, 'problems')).catch(() => []);
      const all = await Promise.all(names.filter((n) => n.endsWith('.json')).map((n) => this.getProblems(n.slice(0, -5))));
      return all.filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async publishProblems(p) {
      await mkdir(LOCAL_PROBLEMS, { recursive: true });
      const file = path.join(LOCAL_PROBLEMS, `${checkId(p.slug)}.json`);
      await writeFile(file, toJson(p));
      return { where: file };
    },
    async getPublishedProblems(slug) {
      return readJson(path.join(LOCAL_PROBLEMS, `${checkId(slug)}.json`));
    },
    async saveUseFit(draft) {
      await mkdir(path.join(LOCAL_DRAFTS, 'usefit'), { recursive: true });
      await writeFile(path.join(LOCAL_DRAFTS, 'usefit', `${checkId(draft.id)}.json`), toJson(draft));
      return draft;
    },
    async getUseFit(id) {
      return readJson(path.join(LOCAL_DRAFTS, 'usefit', `${checkId(id)}.json`));
    },
    async listUseFits() {
      const names = await readdir(path.join(LOCAL_DRAFTS, 'usefit')).catch(() => []);
      const all = await Promise.all(names.filter((n) => n.endsWith('.json')).map((n) => this.getUseFit(n.slice(0, -5))));
      return all.filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async publishUseFit(f) {
      await mkdir(LOCAL_USEFIT, { recursive: true });
      const file = path.join(LOCAL_USEFIT, `${checkId(f.type)}.json`);
      await writeFile(file, toJson(f));
      return { where: file };
    },
    async getPublishedUseFit(type) {
      return readJson(path.join(LOCAL_USEFIT, `${checkId(type)}.json`));
    },
    // Locally, publishing writes straight into this folder; you commit it yourself.
    async listOutbox() {
      return [];
    },
    async listSitePages() {
      const dirs = { comparison: LOCAL_COMPARISONS, problems: LOCAL_PROBLEMS, usefit: LOCAL_USEFIT };
      const pages = await Promise.all(PAGE_KINDS.map(async (kind) => {
        const names = (await readdir(dirs[kind]).catch(() => [])).filter((n) => n.endsWith('.json'));
        return Promise.all(names.map(async (n) => ({ kind, slug: n.slice(0, -5), data: await readJson(path.join(dirs[kind], n)) })));
      }));
      return pages.flat();
    },
    async planPutLive() {
      return { go: [], held: [] };
    },
    async pagesBrokenBy(verdict) {
      return { live: pagesBrokenBy(await this.getPublished(verdict.slug), verdict, await this.listSitePages()), waiting: [] };
    },
    async putLive() {
      return { committed: false, items: [], held: [] };
    },
    async getPutLiveReport() {
      return null;
    },
    async getQueue() {
      try {
        return JSON.parse(await readFile(path.join(LOCAL_DRAFTS, 'queue.state'), 'utf8'));
      } catch {
        return [];
      }
    },
    async saveQueue(queue) {
      await mkdir(LOCAL_DRAFTS, { recursive: true });
      await writeFile(path.join(LOCAL_DRAFTS, 'queue.state'), toJson(queue));
    },
    async updateQueue(change) {
      const next = await change(await this.getQueue());
      await this.saveQueue(next);
      return next;
    },
  };
}
