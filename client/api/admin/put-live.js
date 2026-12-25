// /api/admin/put-live (editor only)
//   GET  -> { waiting: [{ kind, slug }], held, last } : approved files that go live next, the ones held back
//           because a live page still cites the old version (pipeline/dependents.js), and the last put-live
//   POST -> puts everything waiting live now, except what is held back, in one commit (one Vercel deploy)
// Approving in /admin only marks a file approved; it goes live with the next
// put-live: this button, or the daily cron (api/cron/put-live.js).
import { isAdmin } from '../../pipeline/auth.js';
import { createStore } from '../../pipeline/store.js';

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!isAdmin(req)) return res.status(401).json({ error: 'Please sign in.' });

  try {
    const store = createStore();
    if (req.method === 'GET') {
      const [plan, last] = await Promise.all([store.planPutLive(), store.getPutLiveReport()]);
      return res.status(200).json({ store: store.kind, waiting: plan.go.map(({ kind, slug }) => ({ kind, slug })), held: plan.held, last });
    }
    if (req.method === 'POST') return res.status(200).json(await store.putLive());
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
}
