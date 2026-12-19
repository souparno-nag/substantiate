import { useCallback, useEffect, useState } from 'react';
import { call } from '../../api';

/** Loads one resolver result for a ledger tab, with a reload function. */
export function useLoad<T extends object>(name: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    const r = await call<T>(name);
    if (r.ok) {
      setData(r);
      setError(null);
    } else setError(r.error);
  }, [name]);
  useEffect(() => {
    reload();
  }, [reload]);
  return { data, error, reload };
}
