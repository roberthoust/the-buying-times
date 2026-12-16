// /api/admin/comparisons (editor only)
//   GET                                  -> every comparison draft (they are small)
//   POST { id, action: "approve" }       -> publish it (both verdicts must be live, every citation must check out)
//   POST { id, action: "reject", reason }
// Articles are written on the editor's Mac: npm run compare -- <slug-a> <slug-b>
import { isAdmin } from '../../pipeline/auth.js';
import { approveComparison, rejectComparison } from '../../pipeline/compare.js';
import { createStore } from '../../pipeline/store.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!isAdmin(req)) return res.status(401).json({ error: 'Please sign in.' });

  try {
    const store = createStore();
    if (req.method === 'GET') return res.status(200).json({ comparisons: await store.listComparisons() });

    if (req.method === 'POST') {
      const { id, action } = req.body || {};
      if (typeof id !== 'string') return res.status(400).json({ error: 'id is required' });
      if (action === 'approve') return res.status(200).json(await approveComparison(store, id));
      if (action === 'reject') return res.status(200).json(await rejectComparison(store, id, { reason: req.body.reason }));
      return res.status(400).json({ error: 'action must be approve or reject' });
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, problems: err.problems });
  }
}
