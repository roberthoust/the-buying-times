// Daily Vercel cron (see vercel.json, 13:00 UTC): puts everything approved in
// /admin since the last update live in one commit, so a day of approvals is
// one deploy. It runs before the IndexNow cron (15:00 UTC), which then sends
// the new pages once they are online.
import { createStore } from '../../pipeline/store.js';

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    return res.status(200).json(await createStore().putLive());
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
