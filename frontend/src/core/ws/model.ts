// The workspace model (docs/v070/arch/ARCH_01 6.1 – 6.7). The source of truth is a flat map of keys to records
// { at, by, value | gone } — one key per unit of ordering, the same names as the bus envelope and this browser's
// storage. The typed workspace is derived from it. No owner: every window holds a replica; the later (at, by) wins
// per key (ARCH_03 6.4), the same rule as storage (core/platform `later`).
import { later, makeClock, type Clock, type Rec, type Store } from '../platform';

export type Entry = Rec;
export type Model = Map<string, Entry>;

/** A change by this window: a value, or gone (a tombstone — a lagging replica cannot bring it back). */
export type Change = { key: string; value?: unknown; gone?: true };
/** What goes on the bus: the change with its act stamp. */
export type Envelope = Change & { at: number; by: string };

/** A key part: '%' and '.' escaped, so an id or option name with a dot (a root from a file name) cannot be read as
 *  another key (review S3-24). `view` reads the parts back with `unpart`. */
export const part = (s: string): string => s.replace(/%/g, '%25').replace(/\./g, '%2E');
export const unpart = (s: string): string => s.replace(/%2E/g, '.').replace(/%25/g, '%');
const P = part;

/** The key families (ARCH_01 6.1 · 6.3). Every id and option name goes through `part`. */
export const K = {
  app: (field: string) => `app.${P(field)}`,
  /** One key per option of the app (UI_05 Q3 · review S3-5): the process side's options that span kinds. */
  appOpt: (name: string) => `app.opt.${P(name)}`,
  root: () => 'root',
  rootOpt: (root: string, opt: string) => `roots.${P(root)}.${P(opt)}`,
  set: (id: string) => `set.${P(id)}`,
  back: (group: string) => `back.${P(group)}`,
  groupTarget: (id: string) => `group.${P(id)}.target`,
  groupPos: (id: string, kind: string) => `group.${P(id)}.pos.${P(kind)}`,
  groupView: (id: string, key: string) => `group.${P(id)}.view.${P(key)}`,
  win: (id: string) => `win.${P(id)}`,
  winOpt: (id: string) => `win.${P(id)}.opt`,
  winView: (id: string) => `win.${P(id)}.view`,
  /** F2 ②: a view value this window keeps to itself (its head's `link[key] === false`) — not the group's. */
  winOwn: (id: string, key: string) => `win.${P(id)}.own.${P(key)}`,
  kindOpt: (kind: string, opt: string) => `kind.${P(kind)}.opt.${P(opt)}`,
  /** rc5 #1 (S9a §1-1): where a window is — its own key, apart from its head (a pin and a move never overwrite each other). */
  winPlace: (id: string) => `win.${P(id)}.place`,
  host: (id: string) => `host.${P(id)}`,
  /** rc5 #1: the tab in use of a frame (none: its last tab). */
  hostTab: (id: string) => `host.${P(id)}.tab`,
  /** rc5 #1: the frame's arrangement (none: not arranged). */
  hostArr: (id: string) => `host.${P(id)}.arr`,
  /** rc5 #2: the frame's '지금 묶음' — what was last pressed in one of its windows (the following windows read their level of it). */
  hostLead: (id: string) => `host.${P(id)}.lead`,
  hostAt: (id: string) => `host.${P(id)}.at`,
  hostSide: (id: string) => `host.${P(id)}.side`,
  /** G9 §2: a saved 창 배치 — one value, replaced whole (core/ws/layout · busKind 'ws' · an older build keeps it unread). */
  layout: (id: string) => `layout.${P(id)}`,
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

/** Merge one stamped entry; returns true when it changed the replica (a later act; the same act again is not). */
export function merge(m: Model, key: string, e: Entry): boolean {
  const old = m.get(key);
  if (old && !later(e, old)) return false;
  m.set(key, e);
  return true;
}

/** What an act did: what to send on the bus, and the keys this browser could not keep (storage full) — the frame says
 *  it once (ARCH_06 6.8 · review S3-22). */
export type Applied = { sent: Envelope[]; unsaved: string[] };

export type Ws = {
  /** This window's replica. */
  readonly model: Model;
  /** Who acts (the window id) — changes when a duplicated tab takes a new id (review S4-6). */
  by: string;
  /** False when an older build shares the storage with a newer one: read only (ARCH_01 6.6 · ARCH_06 6.3). */
  writable: boolean;
  /** An act of this window: stamp, merge, write to storage (this window only), and return what to send on the bus.
   *  The time comes from the window's clock; each key is stamped after what it overwrites (review S3-23). */
  apply(changes: Change[]): Applied;
  /** What another window sent: merge only — never written to storage by the receiver (ARCH_01 6.4). */
  receive(envs: Envelope[]): string[];
  /** Keys this window has, with their stamps (for `have`). */
  heads(): Record<string, { at: number; by: string }>;
};

export function openWs(by: string, store: Store | null, start: Model = new Map(), clock: Clock = makeClock()): Ws {
  const model: Model = start;
  for (const e of model.values()) clock.seen(e.at);
  const ws: Ws = {
    model,
    by,
    writable: true,
    apply(changes) {
      const now = clock.tick();
      const sent: Envelope[] = [];
      const unsaved: string[] = [];
      for (const c of changes) {
        // an act after what this window has seen is after it in meaning too: stamp it after the value it overwrites
        const old = model.get(c.key);
        const at = old ? Math.max(now, old.at + 1) : now;
        clock.seen(at);
        const e: Entry = c.gone ? { at, by: ws.by, gone: true } : { at, by: ws.by, value: c.value };
        merge(model, c.key, e);
        if (store && ws.writable) {
          const r = c.gone ? store.gone(c.key, at, ws.by) : store.put(c.key, c.value, at, ws.by);
          if (r === 'full') unsaved.push(c.key);
        }
        sent.push({ ...c, at, by: ws.by });
      }
      return { sent, unsaved };
    },
    receive(envs) {
      const changed: string[] = [];
      for (const v of envs) {
        clock.seen(v.at);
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

/** The workspace as text (structure test ④ — V070_PLAN2 4-3): its live entries (with when and by whom each was written). */
export function wsToText(m: Model): string {
  return JSON.stringify({ anda: 1, entries: [...m].filter(([, e]) => live(e)) });
}
/** A workspace's model back from its text (null: not one). */
export function wsFromText(text: string): Model | null {
  try {
    const o = JSON.parse(text) as { anda?: number; entries?: [string, Entry][] };
    return o && o.anda === 1 && Array.isArray(o.entries) ? new Map(o.entries) : null;
  } catch { return null; }
}
