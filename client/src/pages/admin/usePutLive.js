// Approved files that aren't on the site yet, and the "Put live now" action.
// Approving in /admin only marks a file approved; everything approved goes
// live together in one commit (one Vercel deploy): from the button, or from
// the daily cron at 13:00 UTC.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { call } from './useComparisons.js';
import { waitingKeys } from './status.js';

export const PutLiveContext = createContext({ isWaiting: () => false, isHeld: () => false, refresh: async () => {} });
export const usePutLiveState = () => useContext(PutLiveContext);

export function usePutLive(enabled) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    try {
      setData(await call('/api/admin/put-live'));
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);
  useEffect(() => {
    if (enabled) refresh();
  }, [enabled, refresh]);
  const putLive = useCallback(async () => {
    setBusy(true);
    try {
      const result = await call('/api/admin/put-live', { method: 'POST' });
      await refresh();
      return result;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setBusy(false);
    }
  }, [refresh]);
  const keys = useMemo(() => waitingKeys([...(data?.waiting || []), ...(data?.held || [])]), [data]);
  const heldKeys = useMemo(() => waitingKeys(data?.held), [data]);
  const isWaiting = useCallback((kind, slug) => keys.has(`${kind}:${slug}`), [keys]);
  const isHeld = useCallback((kind, slug) => heldKeys.has(`${kind}:${slug}`), [heldKeys]);
  return { waiting: data?.waiting || [], held: data?.held || [], last: data?.last || null, store: data?.store, error, busy, refresh, putLive, isWaiting, isHeld };
}
