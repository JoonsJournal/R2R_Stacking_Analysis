// The workspace model (docs/v070/arch/ARCH_01 6.1 – 6.7). The source of truth is a flat map of keys to records
// { at, by, value | gone } — one key per unit of ordering, the same names as the bus envelope and this browser's
// storage. The typed workspace is derived from it. No owner: every window holds a replica; the later (at, by) wins
// per key (ARCH_03 6.4), the same rule as storage (core/platform `later`).
import { later, type Rec, type Store } from '../platform';

export type Entry = Rec;
export type Model = Map<string, Entry>;

/** A change by this window: a value, or gone (a tombstone — a lagging replica cannot bring it back). */
export type Change = { key: string; value?: unknown; gone?: true };
/** What goes on the bus: the change with its act stamp. */
export type Envelope = Change & { at: number; by: string };

/** The key families (ARCH_01 6.1 · 6.3). Ids and option keys must not contain a dot. */
export const K = {
  app: (field: string) => `app.${field}`,
  root: () => 'root',
  rootOpt: (root: string, opt: string) => `roots.${root}.${opt}`,
  set: (id: string) => `set.${id}`,
  back: (group: string) => `back.${group}`,
  groupTarget: (id: string) => `group.${id}.target`,
  groupPos: (id: string, kind: string) => `group.${id}.pos.${kind}`,
  groupView: (id: string, key: string) => `group.${id}.view.${key}`,
  win: (id: string) => `win.${id}`,
  winOpt: (id: string) => `win.${id}.opt`,
  winView: (id: string) => `win.${id}.view`,
  kindOpt: (kind: string, opt: string) => `kind.${kind}.opt.${opt}`,
  host: (id: string) => `host.${id}`,
  hostBoards: (id: string) => `host.${id}.boards`,
  hostAt: (id: string) => `host.${id}.at`,
  hostSide: (id: string) => `host.${id}.side`,
};

/** Which bus kind a key travels in (ARCH_01 6.3 · ARCH_03 6.3). */
export function busKind(key: string): 'set' | 'grp' | 'win' | 'ws' {
  if (key.startsWith('set.') || key.startsWith('back.')) return 'set';
  if (key.startsWith('group.')) return 'grp';
  if (key.startsWith('win.')) return 'win';
  return 'ws';
}

export const live = (e: Entry | undefined): boolean => !!e && !e.gone;
export const value = <T,>(m: Model, key: string): T | undefined => {
  const e = m.get(key);
  return e && !e.gone ? (e.value as T) : undefined;
};

/** Merge one stamped entry; returns true when it changed the replica (a later act). */
export function merge(m: Model, key: string, e: Entry): boolean {
  const old = m.get(key);
  if (old && !later(e, old) && !(e.at === old.at && e.by === old.by)) return false;
  if (old && old.at === e.at && old.by === e.by) return false; // the same act again
  m.set(key, e);
  return true;
}

export type Ws = {
  /** This window's replica. */
  readonly model: Model;
  /** False when an older build shares the storage with a newer one: read only (ARCH_01 6.6 · ARCH_06 6.3). */
  writable: boolean;
  /** An act of this window: stamp, merge, write to storage (this window only), and return what to send on the bus. */
  apply(changes: Change[], at: number): Envelope[];
  /** What another window sent: merge only — never written to storage by the receiver (ARCH_01 6.4). */
  receive(envs: Envelope[]): string[];
  /** Keys this window has, with their stamps (for `have`). */
  heads(): Record<string, { at: number; by: string }>;
};

export function openWs(by: string, store: Store | null, start: Model = new Map()): Ws {
  const model: Model = start;
  const ws: Ws = {
    model,
    writable: true,
    apply(changes, at) {
      const out: Envelope[] = [];
      for (const c of changes) {
        const e: Entry = c.gone ? { at, by, gone: true } : { at, by, value: c.value };
        if (!merge(model, c.key, e)) continue; // a later act already holds this key
        if (store && ws.writable) {
          if (c.gone) store.gone(c.key, at, by); else store.put(c.key, c.value, at, by);
        }
        out.push({ ...c, at, by });
      }
      return out;
    },
    receive(envs) {
      const changed: string[] = [];
      for (const v of envs) {
        const e: Entry = v.gone ? { at: v.at, by: v.by, gone: true } : { at: v.at, by: v.by, value: v.value };
        if (merge(model, v.key, e)) changed.push(v.key);
      }
      return changed;
    },
    heads() {
      const h: Record<string, { at: number; by: string }> = {};
      for (const [k, e] of model) h[k] = { at: e.at, by: e.by };
      return h;
    },
  };
  return ws;
}

/** Keys where the other side has a later act — what to ask with `need` (ARCH_01 6.5 ③). */
export function needed(mine: Model, theirs: Record<string, { at: number; by: string }>): string[] {
  const out: string[] = [];
  for (const [k, h] of Object.entries(theirs)) {
    const e = mine.get(k);
    if (!e || later(h, e)) out.push(k);
  }
  return out;
}
