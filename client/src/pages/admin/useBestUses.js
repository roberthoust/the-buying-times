// Loads the AI best-for rankings for the Best-for pages tab (and its count).
import { useCallback, useEffect, useState } from 'react';
import { call } from './useComparisons.js';

export function useBestUses(enabled) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try {
      setItems((await call('/api/admin/best-uses')).rankings);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);
  useEffect(() => {
    if (enabled) refresh();
  }, [enabled, refresh]);
  return { items, error, refresh };
}
