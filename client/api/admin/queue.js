// /api/admin/queue (editor only): the "To research" list.
//   GET                               -> queue items
//   POST   { name, asin, note }       -> add a product
//   DELETE ?id=<id>[,<id>...]         -> remove one or more products
import { isAdmin } from '../../pipeline/auth.js';
import { addToQueue, removeFromQueue } from '../../pipeline/queue.js';
import { createStore } from '../../pipeline/store.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!isAdmin(req)) return res.status(401).json({ error: 'Please sign in.' });
  try {
    const store = createStore();
    if (req.method === 'GET') return res.status(200).json({ queue: await store.getQueue() });
    if (req.method === 'POST') return res.status(200).json(await addToQueue(store, req.body || {}));
    if (req.method === 'DELETE') {
      const ids = String(req.query?.id || '').split(',').map((s) => s.trim()).filter(Boolean);
      return res.status(200).json({ ok: true, ...(await removeFromQueue(store, ids)) });
    }
    res.setHeader('Allow', 'GET, POST, DELETE');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
}
