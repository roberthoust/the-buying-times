// /api/admin/problems (editor only): "common problems" articles
//   GET                                  -> every problems-page draft (they are small)
//   POST { id, action: "approve" }       -> publish it (the verdict must be live, every citation and number must check out)
//   POST { id, action: "reject", reason }
//   POST { id, action: "hold", reason } and { id, action: "release" } -> put it on hold, or end the hold
// Articles are written locally: npm run problems -- <verdict-slug>
import { isAdmin } from '../../pipeline/auth.js';
import { approveProblems, rejectProblems } from '../../pipeline/problems.js';
import { putOnHold, releaseHold } from '../../pipeline/hold.js';
import { createStore } from '../../pipeline/store.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!isAdmin(req)) return res.status(401).json({ error: 'Please sign in.' });

  try {
    const store = createStore();
    if (req.method === 'GET') return res.status(200).json({ problems: await store.listProblems() });

    if (req.method === 'POST') {
      const { id, action } = req.body || {};
      if (typeof id !== 'string') return res.status(400).json({ error: 'id is required' });
      if (action === 'approve') return res.status(200).json(await approveProblems(store, id));
      if (action === 'reject') return res.status(200).json(await rejectProblems(store, id, { reason: req.body.reason }));
      if (action === 'hold') return res.status(200).json(await putOnHold(store, 'problems', id, { reason: req.body.reason }));
      if (action === 'release') return res.status(200).json(await releaseHold(store, 'problems', id));
      return res.status(400).json({ error: 'action must be approve, reject, hold or release' });
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, problems: err.problems });
  }
}
