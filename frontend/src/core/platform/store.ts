// The one face of this browser's storage for the new frame (docs/v070/arch/ARCH_06 6.1 · ARCH_01 6.4).
// One record per key: { at, by, value } — the later act wins (compared before writing), a removal is a tombstone,
// keys of an unknown newer shape are never read or touched. Names: anda.<app>.ws<shape>.<key> (ARCH_10 B-8:
// two apps on one origin must not read or wipe each other). Only this file touches localStorage.
//
// The gap that stays (ARCH_01 Q13 · review S2-19): localStorage has no compare-and-write in one step, so two
// windows writing the same key within about a millisecond can leave the earlier value stored. Live windows are
// kept right by the bus; only a full close and reopen can come back one step old for that key.

export type Rec<T = unknown> = { at: number; by: string; value?: T; gone?: true };

/** What a write did: written · a later act is already kept · the browser store is full (the caller sweeps and says so). */
export type PutResult = 'written' | 'older' | 'full';

/** The one order of acts, the same as the bus (docs/v070/arch/ARCH_03 6.4): the larger (at, by) wins — on the same
 *  `at` the window id later in character order, so every window reaches the same answer. */
export const later = (a: { at: number; by: string }, b: { at: number; by: string }): boolean => a.at > b.at || (a.at === b.at && a.by > b.by);

/** The storage underneath — localStorage in a browser, a Map in tests. */
export type Raw = {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
  key(i: number): string | null;
  readonly length: number;
};

export type Store = {
  /** The place this store writes under, e.g. `anda.app.ws1.`. */
  readonly place: string;
  read<T>(key: string): Rec<T> | null;
  /** Write unless a later act (by `later`) is already kept. The same act again is written (it changes nothing). */
  put<T>(key: string, value: T, at: number, by: string): PutResult;
  /** Remove by a tombstone (so a lagging window cannot bring the value back). */
  gone(key: string, at: number, by: string): PutResult;
  /** Own keys (without the place), live and tombstoned. */
  keys(): string[];
  /** Bytes used under this place (UTF-16 code units × 2, as browsers count). */
  size(): number;
  /** Remove own keys the picker chooses; returns the removed keys (the caller says what was removed). */
  sweep(pick: (key: string, rec: Rec) => boolean): string[];
  /** False when the browser keeps nothing (a private window, a full store): the app lives on the bus alone. */
  readonly ok: boolean;
};

const APP = /^[a-z][a-z0-9-]{1,30}$/;

/** The shapes of `app` that have keys in this browser's storage (to know a newer build wrote here — review S3-25). */
export function shapesOf(app: string, raw: Raw | null = browserRaw()): number[] {
  if (!raw) return [];
  // every regex character of the app name is taken as itself (review S3-5 §3 — not only '-')
  const re = new RegExp(`^anda\\.${app.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&')}\\.ws(\\d+)\\.`);
  const out = new Set<number>();
  for (let i = 0; i < raw.length; i++) { const m = re.exec(raw.key(i) ?? ''); if (m) out.add(Number(m[1])); }
  return [...out].sort((a, b) => a - b);
}

export function placeOf(app: string, shape: number): string {
  if (!APP.test(app)) throw new Error(`app id must be lower-case letters, digits and '-': ${app}`);
  if (!Number.isInteger(shape) || shape < 1) throw new Error(`shape must be a whole number from 1: ${shape}`);
  return `anda.${app}.ws${shape}.`;
}

function browserRaw(): Raw | null {
  try {
    const s = globalThis.localStorage;
    const probe = '__anda_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

/** A Map behind the Raw face — for tests, and the fallback when the browser keeps nothing. */
export function memoryRaw(): Raw {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
    key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
  };
}

export function openStore(app: string, shape: number, raw: Raw | null = browserRaw()): Store {
  const place = placeOf(app, shape);
  const ok = raw !== null;
  const r = raw ?? memoryRaw();
  const parse = (s: string | null): Rec | null => {
    if (s == null) return null;
    try {
      const v = JSON.parse(s) as Rec;
      return v && typeof v.at === 'number' && typeof v.by === 'string' ? v : null;
    } catch {
      return null;
    }
  };
  const read = <T,>(key: string) => parse(r.getItem(place + key)) as Rec<T> | null;
  const write = (key: string, rec: Rec): PutResult => {
    const old = read(key);
    if (old && later(old, rec)) return 'older';
    try {
      r.setItem(place + key, JSON.stringify(rec));
      return 'written';
    } catch {
      return 'full'; // the caller sweeps and says so (ARCH_06 6.8)
    }
  };
  const keys = () => {
    const out: string[] = [];
    for (let i = 0; i < r.length; i++) {
      const k = r.key(i);
      if (k && k.startsWith(place)) out.push(k.slice(place.length));
    }
    return out;
  };
  return {
    place,
    ok,
    read,
    put: (key, value, at, by) => write(key, { at, by, value }),
    gone: (key, at, by) => write(key, { at, by, gone: true }),
    keys,
    size: () => keys().reduce((n, k) => n + 2 * ((place + k).length + (r.getItem(place + k)?.length ?? 0)), 0),
    sweep: (pick) => {
      const out: string[] = [];
      for (const k of keys()) {
        const rec = read(k);
        if (rec && pick(k, rec)) { r.removeItem(place + k); out.push(k); }
      }
      return out;
    },
  };
}
