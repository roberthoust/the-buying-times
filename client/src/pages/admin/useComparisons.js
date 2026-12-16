// Loads the comparison drafts for the Comparisons tab (and its count).
import { useCallback, useEffect, useState } from 'react';

export async function call(path, options = {}) {
  const res = await fetch(path, { ...options, headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { status: res.status });
  return data;
}

export function useComparisons(enabled) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try {
      setItems((await call('/api/admin/comparisons')).comparisons);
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

