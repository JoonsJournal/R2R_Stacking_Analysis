import { useEffect, useState } from 'react';

/** Load async data; re-runs when deps change. Returns [data, error, loading]. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): [T | null, string | null, boolean] {
  const [state, setState] = useState<{ data: T | null; err: string | null; loading: boolean }>({ data: null, err: null, loading: true });
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    fn().then(
      (data) => alive && setState({ data, err: null, loading: false }),
      (e: unknown) => alive && setState({ data: null, err: String(e), loading: false }),
    );
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return [state.data, state.err, state.loading];
}
