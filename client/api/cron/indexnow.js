// Daily Vercel cron (see vercel.json): sends verdicts and "common problems"
// pages approved or updated in the last two days to IndexNow. It runs on the live deployment, so the pages
// it sends are already online (approving commits a verdict, and the page goes
// live a minute or two later, after Vercel rebuilds the site).
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { recentUrls, submitUrls } from '../../pipeline/indexnow.js';
import { bestUsePages } from '../../src/lib/bestUse.js';

export default async function handler(req, res) {
  if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const dir = path.join(process.cwd(), 'src', 'data', 'verdicts');
  const files = (await readdir(dir)).filter((f) => f.endsWith('.json'));
  const verdicts = await Promise.all(files.map(async (f) => JSON.parse(await readFile(path.join(dir, f), 'utf8'))));
  const problemsDir = path.join(process.cwd(), 'src', 'data', 'problems');
  const problemFiles = (await readdir(problemsDir).catch(() => [])).filter((f) => f.endsWith('.json'));
  const problems = await Promise.all(problemFiles.map(async (f) => JSON.parse(await readFile(path.join(problemsDir, f), 'utf8'))));
  const mapping = JSON.parse(await readFile(path.join(process.cwd(), 'src', 'data', 'finder.json'), 'utf8'));
  const useFitDir = path.join(process.cwd(), 'src', 'data', 'useFit');
  const useFitFiles = (await readdir(useFitDir).catch(() => [])).filter((f) => f.endsWith('.json'));
  const useFits = await Promise.all(useFitFiles.map(async (f) => JSON.parse(await readFile(path.join(useFitDir, f), 'utf8'))));
  const urls = recentUrls(verdicts, { problems, usePages: bestUsePages(mapping, useFits, verdicts) });
  try {
    return res.status(200).json({ urls, ...(await submitUrls(urls)) });
  } catch (err) {
    return res.status(502).json({ urls, error: err.message });
  }
}
