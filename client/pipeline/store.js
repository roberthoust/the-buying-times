// Where drafts live and how an approved verdict gets published.
//
// With GITHUB_TOKEN set (Vercel and normally on your computer too):
//   drafts  -> private repo DRAFTS_REPO, file drafts/<id>.json
//   publish -> commits client/src/data/verdicts/<slug>.json to SITE_REPO main,
//              which makes Vercel rebuild and deploy the site
// Without GITHUB_TOKEN (local testing): drafts go to client/.drafts/ and
// publishing writes the verdict file into this folder; you commit it yourself.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOCAL_DRAFTS = path.join(ROOT, '.drafts');
const LOCAL_VERDICTS = path.join(ROOT, 'src', 'data', 'verdicts');
const VERDICT_PATH = (slug) => `client/src/data/verdicts/${slug}.json`;
const LOCAL_COMPARISONS = path.join(ROOT, 'src', 'data', 'comparisons');
const COMPARISON_PATH = (slug) => `client/src/data/comparisons/${slug}.json`;
const LOCAL_PROBLEMS = path.join(ROOT, 'src', 'data', 'problems');
const PROBLEMS_PATH = (slug) => `client/src/data/problems/${slug}.json`;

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
const IMAGE_PATH = (slug) => `client/public/images/reviews/${slug}/cover.jpg`;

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
        await ghPutRaw(siteRepo, IMAGE_PATH(checkId(slug)), bytes, `Product photo: ${slug}`, fetchImpl, branch);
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
        await ghPutFile(siteRepo, VERDICT_PATH(checkId(verdict.slug)), verdict, `Publish verdict: ${verdict.productName}`, fetchImpl, branch);
        return { where: `${siteRepo}@${branch}/${VERDICT_PATH(verdict.slug)}` };
      },
      async getPublished(slug) {
        return (await ghGetFile(siteRepo, VERDICT_PATH(checkId(slug)), fetchImpl, branch))?.data || null;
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
        await ghPutFile(siteRepo, COMPARISON_PATH(checkId(c.slug)), c, `Publish comparison: ${c.slug}`, fetchImpl, branch);
        return { where: `${siteRepo}@${branch}/${COMPARISON_PATH(c.slug)}` };
      },
      async getPublishedComparison(slug) {
        return (await ghGetFile(siteRepo, COMPARISON_PATH(checkId(slug)), fetchImpl, branch))?.data || null;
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
        await ghPutFile(siteRepo, PROBLEMS_PATH(checkId(p.slug)), p, `Publish problems page: ${p.slug}`, fetchImpl, branch);
        return { where: `${siteRepo}@${branch}/${PROBLEMS_PATH(p.slug)}` };
      },
      async getPublishedProblems(slug) {
        return (await ghGetFile(siteRepo, PROBLEMS_PATH(checkId(slug)), fetchImpl, branch))?.data || null;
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
