// Weekly Vercel cron (see vercel.json): checks every source link on the
// published verdicts and saves a report the editor sees in /admin.
// Vercel sends "Authorization: Bearer <CRON_SECRET>" with cron requests.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { checkVerdictLinks } from '../../pipeline/links.js';
import { createStore } from '../../pipeline/store.js';

export const config = { maxDuration: 300 };

export default async function handler(req, res) {
  if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const dir = path.join(process.cwd(), 'src', 'data', 'verdicts');
  const files = (await readdir(dir)).filter((f) => f.endsWith('.json'));
  const verdicts = await Promise.all(files.map(async (f) => JSON.parse(await readFile(path.join(dir, f), 'utf8'))));
  const report = await checkVerdictLinks(verdicts);
  await createStore().saveReport(report);
  return res.status(200).json(report);
}
