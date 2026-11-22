// Starting a window (docs/v070/arch/ARCH_01 6.5 · 6.6): read this browser's storage and draw at once — no waiting.
// If this shape's place is empty, copy up from the nearest older shape's place (never modifying it); a newer shape's
// place is never read. Tombstones older than the keep time are swept on start.
import { openStore, type Raw, type Store } from '../platform';
import type { Model } from './model';

/** One step up: a pure function from the keys of shape n to the keys of shape n+1. */
export type Up = (entries: Map<string, { at: number; by: string; value?: unknown; gone?: true }>) => Map<string, { at: number; by: string; value?: unknown; gone?: true }>;

export type Loaded = { store: Store; model: Model; from: 'own' | { copiedFrom: number } | 'empty'; swept: string[] };

const readAll = (s: Store): Model => {
  const m: Model = new Map();
  for (const k of s.keys()) {
    const e = s.read(k);
    if (e) m.set(k, e);
  }
  return m;
};

/**
 * Open the workspace of `app` at shape `shape`. `ups[n]` lifts shape n to n+1 (ups[1] lifts 1 → 2 …).
 * `keepTombsMs`: tombstones older than this (from `now`) are removed from storage on start.
 */
export function load(app: string, shape: number, ups: Record<number, Up>, opt: { raw?: Raw | null; now?: number; keepTombsMs?: number } = {}): Loaded {
  const store = opt.raw === undefined ? openStore(app, shape) : openStore(app, shape, opt.raw);
  let model = readAll(store);
  let from: Loaded['from'] = model.size ? 'own' : 'empty';
  if (!model.size) {
    for (let n = shape - 1; n >= 1; n--) {
      const old = opt.raw === undefined ? openStore(app, n) : openStore(app, n, opt.raw);
      let m = readAll(old);
      if (!m.size) continue;
      for (let k = n; k < shape; k++) {
        const up = ups[k];
        if (!up) throw new Error(`no step from shape ${k} to ${k + 1}`);
        m = up(m);
      }
      for (const [k, e] of m) {
        if (e.gone) store.gone(k, e.at, e.by); else store.put(k, e.value, e.at, e.by);
      }
      model = m;
      from = { copiedFrom: n };
      break;
    }
  }
  const swept: string[] = [];
  if (opt.keepTombsMs != null) {
    const limit = (opt.now ?? Date.now()) - opt.keepTombsMs;
    for (const k of store.sweep((_, r) => !!r.gone && r.at < limit)) { model.delete(k); swept.push(k); }
  }
  return { store, model, from, swept };
}
