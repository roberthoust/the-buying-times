// Daily Vercel cron (see vercel.json): sends verdicts and "common problems"
// pages approved or updated in the last two days to IndexNow. It runs on the live deployment, so the pages
// it sends are already online (approving commits a verdict, and the page goes
// live a minute or two later, after Vercel rebuilds the site).
import { recentUrls, submitUrls } from '../../pipeline/indexnow.js';
import { readData, readDataFolder } from '../../pipeline/siteData.js';
import { bestUsePages } from '../../src/lib/bestUse.js';

export default async function handler(req, res) {
  if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const verdicts = await readDataFolder('verdicts');
  const problems = await readDataFolder('problems').catch(() => []);
  const mapping = await readData('finder.json');
  const useFits = await readDataFolder('useFit').catch(() => []);
  const urls = recentUrls(verdicts, { problems, usePages: bestUsePages(mapping, useFits, verdicts) });
  try {
    return res.status(200).json({ urls, ...(await submitUrls(urls)) });
  } catch (err) {
    return res.status(502).json({ urls, error: err.message });
  }
}
