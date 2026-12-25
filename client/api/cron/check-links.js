// Weekly Vercel cron (see vercel.json): checks every source link on the
// published verdicts and saves a report shown in /admin.
// Vercel sends "Authorization: Bearer <CRON_SECRET>" with cron requests.
import { checkVerdictLinks } from '../../pipeline/links.js';
import { readDataFolder } from '../../pipeline/siteData.js';
import { createStore } from '../../pipeline/store.js';

export const config = { maxDuration: 300 };

export default async function handler(req, res) {
  if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const verdicts = await readDataFolder('verdicts');
  const report = await checkVerdictLinks(verdicts);
  await createStore().saveReport(report);
  return res.status(200).json(report);
}
