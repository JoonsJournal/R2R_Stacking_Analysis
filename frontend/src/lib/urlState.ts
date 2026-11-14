import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';

/** Keep one screen setting in the URL: applied from the URL once on mount, written back (replace)
 *  whenever it changes. The default value is left out of the URL. */
export function useUrlState<T extends string | number>(key: string, value: T, apply: (v: T) => void,
  parse: (s: string) => T | null, dflt: T): void {
  const [sp, setSp] = useSearchParams();
  const applied = useRef(false);
  useEffect(() => {
    if (applied.current) return;
    applied.current = true;
    const raw = sp.get(key);
    const v = raw == null ? null : parse(raw);
    if (v != null && v !== value) apply(v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!applied.current) return;
    const cur = new URLSearchParams(window.location.search);
    const want = value === dflt ? null : String(value);
    if (cur.get(key) === want) return;
    if (want == null) cur.delete(key); else cur.set(key, want);
    setSp(cur, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
}
