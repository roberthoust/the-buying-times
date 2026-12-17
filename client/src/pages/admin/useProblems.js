// Loads the "common problems" drafts for the Problem pages tab (and its count).
import { useCallback, useEffect, useState } from 'react';
import { call } from './useComparisons.js';

export function useProblems(enabled) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try {
      setItems((await call('/api/admin/problems')).problems);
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
