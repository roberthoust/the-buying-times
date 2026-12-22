// /api/admin/best-uses (editor only): AI rankings of how well each product
// fits each use, one per product type ("Best-for pages" in /admin)
//   GET                              -> every ranking draft
//   POST { id, action: "approve" }   -> approve it as a whole (every citation and number must check out)
//   POST { id, action: "reject", reason }
// Rankings are written on the editor's Mac: npm run best-uses -- <type>
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { isAdmin } from '../../pipeline/auth.js';
import { approveUseFit, rejectUseFit } from '../../pipeline/bestUses.js';
import { createStore } from '../../pipeline/store.js';

const finder = () => JSON.parse(readFileSync(path.join(process.cwd(), 'src', 'data', 'finder.json'), 'utf8'));

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!isAdmin(req)) return res.status(401).json({ error: 'Please sign in.' });

  try {
    const store = createStore();
    if (req.method === 'GET') return res.status(200).json({ rankings: await store.listUseFits() });

    if (req.method === 'POST') {
      const { id, action } = req.body || {};
      if (typeof id !== 'string') return res.status(400).json({ error: 'id is required' });
      if (action === 'approve') {
        const draft = await store.getUseFit(id);
        const uses = (finder()[draft?.useFit?.type]?.uses || []).map((u) => u.id);
        return res.status(200).json(await approveUseFit(store, id, { uses }));
      }
      if (action === 'reject') return res.status(200).json(await rejectUseFit(store, id, { reason: req.body.reason }));
      return res.status(400).json({ error: 'action must be approve or reject' });
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, problems: err.problems });
  }
}
