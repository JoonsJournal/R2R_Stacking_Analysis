import { useCallback, useEffect, useState } from 'react';

/** Load async data; re-runs when deps change or on retry(). Returns [data, error, loading, retry].
 *  The error text names status, request path and request ID (api.ApiError) — screens show it with
 *  a [다시 시도] button instead of waiting forever. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): [T | null, string | null, boolean, () => void] {
  const [state, setState] = useState<{ data: T | null; err: string | null; loading: boolean }>({ data: null, err: null, loading: true });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, err: null, loading: true }));
    fn().then(
      (data) => alive && setState({ data, err: null, loading: false }),
      (e: unknown) => alive && setState({ data: null, err: e instanceof Error ? e.message : String(e), loading: false }),
    );
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);
  const retry = useCallback(() => setNonce((n) => n + 1), []);
  return [state.data, state.err, state.loading, retry];
}
