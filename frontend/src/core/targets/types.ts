// Targets and sets — the shapes (docs/v070/arch/ARCH_02 6.1 – 6.6). Core knows kinds only by id;
// what a kind means is registered by the process side.

export type KindId = string;

/** A kind of node, registered by the process side (ARCH_02 6.1). */
export type Kind = {
  id: KindId;
  /** The kind above in its tree; none = the root kind of a tree (an app may have several trees). */
  parent: KindId | null;
  term: string;
  /** Names that never move · names that can move (the tree gives an anchor) · the tree decides per node. */
  stable: boolean | 'tree';
  /** A positional kind lives in the sync group's position tier, never in a set. */
  positional: boolean;
  pick: boolean;
  /** Positional kinds only (shape — ARCH_02 6.1): one step, how to snap, how to write a value. */
  step?: number;
  snap?: 'whole' | 'none';
  format?: (v: number) => string;
  /** Positional kinds only (shape): kinds that convert into each other, and the pure converter. */
  family?: string;
  convert?: (v: number, from: KindId, fromOn: TargetRef | null, to: KindId, toOn: TargetRef | null) => number | null;
};

/** A pointer to one node (ARCH_02 6.2). Its key is `root/kind:id`; anchor and via are not part of it. */
export type TargetRef = {
  root: string;
  kind: KindId;
  id: string;
  /** Kinds whose names can move: the first and last stable node below, to find it again. */
  anchor?: [TargetRef, TargetRef];
  /** Ancestors seen when picked — a hint, trusted only on the same tree version. */
  via?: string[];
};

const esc = (s: string) => s.replace(/%/g, '%25').replace(/\//g, '%2F').replace(/:/g, '%3A');
const unesc = (s: string) => s.replace(/%3A/g, ':').replace(/%2F/g, '/').replace(/%25/g, '%');
/** The key of a pointer: `root/kind:id` — '/' and ':' (and '%') in the root and the kind are escaped, so a root that
 *  came from a file name cannot be read as another key (review S3-24). The id is everything after the first ':'. */
// (a root and a kind are few and come again on every resolve of a large set — escaped once each: the same keys, cheaper)
const escMemo = new Map<string, string>();
const escOnce = (s: string) => { let v = escMemo.get(s); if (v === undefined) { v = esc(s); if (escMemo.size < 4096) escMemo.set(s, v); } return v; };
export const keyOf = (r: TargetRef): string => `${escOnce(r.root)}/${escOnce(r.kind)}:${r.id}`;
export function parseKey(k: string): TargetRef | null {
  const m = /^([^/]+)\/([^:]+):(.+)$/.exec(k);
  return m ? { root: unesc(m[1]), kind: unesc(m[2]), id: m[3] } : null;
}
export const sameRef = (a: TargetRef | null | undefined, b: TargetRef | null | undefined): boolean =>
  !!a && !!b && keyOf(a) === keyOf(b);

export type Span = { a: TargetRef; b: TargetRef };
/** The fence (ARCH_02 5.2): the range used when a node member is drawn whole. Held whole, passed on. */
export type Fence = { period?: [string, string]; /** 걸음 3-1 (U-152): the app's filters — key = its filter id · value = the ids kept (same key: or · keys: and · none: all) */ only?: Record<string, string[]> };

export type Origin = { how: 'explorer' | 'chart' | 'result' | 'address' | 'legacy' | 'side' | 'pin'; by?: string; of?: string; ref?: string };

/** A named set in the workspace (ARCH_02 6.3). Members are node pointers, in the order picked, each key once. */
export type TargetSet = {
  id: string;
  name?: string;
  origin: Origin;
  members: TargetRef[];
  /** The current one: a member or a node below a member. Never a positional kind. */
  cur: TargetRef | null;
  span: Span | null;
  fence: Fence;
  /** A kept set is never overwritten by picking; picking moves to a new temporary set. */
  kept: boolean;
  at: number;
  by: string;
};

export type Way = 'one' | 'concat' | 'overlay' | 'tiles' | 'page' | 'pool';

/** What one slot of a window kind takes (ARCH_02 6.4). A kind has a main slot and may name more (`more`). */
export type Takes = {
  unit: KindId;
  way: Way;
  fit: 'up' | 'down' | 'both' | 'none';
  mark?: KindId[];
  part?: 'marks' | 'whole' | 'both';
  picks?: KindId[];
  min?: number;
  max?: number;
  over?: 'page' | 'refuse';
  /** F3 (rc1 field): going down, only from these kinds (every unit far below a high member is not one window's —
   *  refused at once, nothing loaded); none named: from any kind above. */
  downFrom?: KindId[];
  /** F3: paged (`over: 'page'`) — at most this many units in all; more: refused, said with the count. */
  pageMax?: number;
  same?: KindId[];
  mixed?: 'split' | 'refuse';
  order?: 'picked' | 'tree';
  /** Nothing picked: the data set in use, whole (the level table's D — review S7-29 §3: a frame rule, not one kind's). */
  empty?: 'root';
};

export type Pick = 'all' | 'cur' | { fixed: string };

/** How one window is bound (ARCH_02 6.5). */
export type Binding = {
  set: 'follow' | string;
  pick: Pick;
  /** Shape only: the other slots' bindings; a missing slot takes from the same set (dealt by kind). */
  more?: Record<string, { set: 'follow' | string; pick: Pick }>;
};

export type Unit = { ref: TargetRef; marks: TargetRef[]; from: TargetRef[] };

export type State =
  | { k: 'ok' }
  | { k: 'loading' }
  | { k: 'empty' }
  | { k: 'few'; min: number }
  | { k: 'over'; n: number; max: number }
  | { k: 'mixed'; by: KindId; groups: string[]; /** the kind draws the groups on one sheet (`mixed: 'split'`) — drawable */ split?: true }
  | { k: 'gone'; refs: TargetRef[] }
  | { k: 'otherRoot' }
  | { k: 'unfit'; refs: TargetRef[] };

export type Left = {
  outside: TargetRef[];
  renamed: { from: TargetRef; to: TargetRef }[];
  widened: { from: TargetRef; to: TargetRef[] }[];
  gone: TargetRef[];
  unfit: TargetRef[];
};

/** What a window draws, and what the frame says (ARCH_02 6.6). */
export type Resolved = {
  units: Unit[];
  part: 'marks' | 'whole';
  left: Left;
  /** Index of the current unit among all units (before paging), and the current node. */
  cur: { index: number | null; ref: TargetRef | null };
  n: { picked: number; units: number };
  /** Paged (`over: 'page'`): every unit, the one drawn among them at `cur.index` (UI_02 B-21). */
  pages?: TargetRef[];
  state: State;
  /** The fingerprint: units + marks + part; the fence only when drawn whole; cur only for `page · one`. */
  key: string;
  more?: Record<string, Resolved>;
};
