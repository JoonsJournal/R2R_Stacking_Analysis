// The roots the explorer shows (review S4-14 — FrameApp split): read at the start, again when the tab is shown and
// every minute — a changed list is read again (UI_07 E-13); an empty list is a list (E-18).
import { useEffect, useRef, useState } from 'react';
import type { AppDef, Root } from './def';

const AGAIN = 'core-roots-again';
/** The app's word that the roots changed (a data set made · renamed) — the list is read again at once, not at the next minute. */
export function rootsChanged(): void { window.dispatchEvent(new Event(AGAIN)); }

export type RootsState = { list: Root[] } | { err: string } | null;

export function useRoots(def: AppDef): { roots: RootsState; list: Root[]; onChange: { current: (() => void) | null } } {
  const [roots, setRoots] = useState<RootsState>(null);
  const seen = useRef<string | null>(null); // (null = not read yet)
  const onChange = useRef<(() => void) | null>(null);
  useEffect(() => {
    const read = () => void def.roots().then((list) => {
      const sig = list.map((r) => `${r.id}:${r.n ?? ''}`).join('|');
      if (sig === seen.current) return;
      const first = seen.current === null;
      seen.current = sig;
      setRoots({ list });
      if (!first) onChange.current?.();
    }, (e: unknown) => setRoots({ err: e instanceof Error ? e.message : String(e) }));
    read();
    const again = setInterval(read, 60000);
    const vis = () => { if (!document.hidden) read(); };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener(AGAIN, read);
    return () => { clearInterval(again); document.removeEventListener('visibilitychange', vis); window.removeEventListener(AGAIN, read); };
  }, [def]);
  return { roots, list: roots && 'list' in roots ? roots.list : [], onChange };
}
