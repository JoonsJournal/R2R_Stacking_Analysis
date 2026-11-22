// An invented process for core's own tests (docs/v070/arch/ARCH_08 6.6 · ARCH_시험 L-4) — 지어낸 보기,
// not any real machine. It has what a second real process presses on (review S2-8b D-1 · D-2 · D-3): two trees,
// a window kind with two slots, and two positional kinds that convert into each other.
//
//   tree 1 (store):  store › shelf › box › item      shelf names can move (anchored by their first and last box)
//   tree 2 (orders): book › order
//   positional:      depth-cm ↔ depth-in (family "depth")
import type { Found, TreeView } from '../targets/tree';
import type { Fence, Kind, TargetRef } from '../targets/types';

export const KINDS: Kind[] = [
  { id: 'store', parent: null, term: 'test.kind.store', stable: true, positional: false, pick: true },
  { id: 'shelf', parent: 'store', term: 'test.kind.shelf', stable: 'tree', positional: false, pick: true },
  { id: 'box', parent: 'shelf', term: 'test.kind.box', stable: true, positional: false, pick: true },
  { id: 'item', parent: 'box', term: 'test.kind.item', stable: true, positional: false, pick: true },
  { id: 'book', parent: null, term: 'test.kind.book', stable: true, positional: false, pick: true },
  { id: 'order', parent: 'book', term: 'test.kind.order', stable: true, positional: false, pick: true },
  { id: 'depth-cm', parent: null, term: 'test.pos.cm', stable: true, positional: true, pick: false, step: 0.5, snap: 'none',
    format: (v) => `${v} cm`, family: 'depth', convert: (v, from, _a, to) => (from === to ? v : to === 'depth-in' ? v / 2.54 : v * 2.54) },
  { id: 'depth-in', parent: null, term: 'test.pos.in', stable: true, positional: true, pick: false, step: 0.25, snap: 'none',
    format: (v) => `${v} in`, family: 'depth', convert: (v, from, _a, to) => (from === to ? v : to === 'depth-cm' ? v * 2.54 : v / 2.54) },
];

export const S = 'st1'; // the root of tree 1
export const B = 'bk1'; // the root of tree 2
export const ref = (kind: string, id: string, root = kind === 'book' || kind === 'order' ? B : S): TargetRef => ({ root, kind, id });

/** The data: shelf → boxes (with the day each box came in), box → items, book → orders. */
type Data = { shelves: string[]; boxes: Record<string, { day: string; shelf: string }>; items: Record<string, string>; orders: Record<string, string> };

export function makeData(): Data {
  return {
    shelves: ['A', 'B', 'C'],
    boxes: {
      A1: { day: '2026-01-01', shelf: 'A' }, A2: { day: '2026-01-02', shelf: 'A' }, A3: { day: '2026-01-03', shelf: 'A' },
      B1: { day: '2026-01-04', shelf: 'B' }, B2: { day: '2026-01-05', shelf: 'B' },
      C1: { day: '2026-02-01', shelf: 'C' },
    },
    items: { 'A1-x': 'A1', 'A1-y': 'A1', 'A2-x': 'A2', 'B1-x': 'B1', 'C1-x': 'C1' },
    orders: { o1: B, o2: B },
  };
}

/** A synchronous tree over the data. `loaded` = shelves whose boxes are known (others answer undefined). */
export function makeTree(d: Data = makeData(), o: { loaded?: Set<string>; moved?: Record<string, Found> } = {}): TreeView {
  const kinds = new Map(KINDS.map((k) => [k.id, k]));
  const inPeriod = (day: string, f: Fence) => !f.period || (day >= f.period[0] && day <= f.period[1]);
  const boxesOf = (shelf: string) => Object.keys(d.boxes).filter((b) => d.boxes[b].shelf === shelf);
  const known = (shelf: string) => !o.loaded || o.loaded.has(shelf);
  const order: string[] = [
    ...d.shelves.map((s) => `shelf:${s}`), ...Object.keys(d.boxes).map((b) => `box:${b}`), ...Object.keys(d.items).map((i) => `item:${i}`),
    ...Object.keys(d.orders).map((x) => `order:${x}`),
  ];
  const tree: TreeView = {
    kind: (id) => kinds.get(id),
    parent: (r) => {
      if (r.kind === 'store' || r.kind === 'book') return null;
      if (r.kind === 'shelf') return ref('store', S);
      if (r.kind === 'box') return d.boxes[r.id] ? ref('shelf', d.boxes[r.id].shelf) : undefined;
      if (r.kind === 'item') return d.items[r.id] ? ref('box', d.items[r.id]) : undefined;
      if (r.kind === 'order') return ref('book', B);
      return undefined;
    },
    children: (r, f) => {
      if (r.kind === 'store') return d.shelves.map((s) => ref('shelf', s));
      if (r.kind === 'shelf') return known(r.id) ? boxesOf(r.id).filter((b) => inPeriod(d.boxes[b].day, f)).map((b) => ref('box', b)) : undefined;
      if (r.kind === 'box') return Object.keys(d.items).filter((i) => d.items[i] === r.id && inPeriod(d.boxes[r.id].day, f)).map((i) => ref('item', i));
      if (r.kind === 'book') return Object.keys(d.orders).map((x) => ref('order', x));
      return [];
    },
    rank: (r) => { const i = order.indexOf(`${r.kind}:${r.id}`); return i < 0 ? undefined : i; },
    inFence: (r, f) => {
      if (r.kind === 'box') return d.boxes[r.id] ? inPeriod(d.boxes[r.id].day, f) : undefined;
      if (r.kind === 'item') return d.items[r.id] ? inPeriod(d.boxes[d.items[r.id]].day, f) : undefined;
      if (r.kind === 'shelf') { if (!known(r.id)) return undefined; return boxesOf(r.id).some((b) => inPeriod(d.boxes[b].day, f)); }
      return true;
    },
    between: (a, b) => {
      if (a.kind !== b.kind || a.root !== b.root) return undefined;
      const all = order.filter((x) => x.startsWith(`${a.kind}:`));
      const i = all.indexOf(`${a.kind}:${a.id}`), j = all.indexOf(`${b.kind}:${b.id}`);
      if (i < 0 || j < 0) return undefined;
      return all.slice(Math.min(i, j), Math.max(i, j) + 1).map((x) => ref(a.kind, x.slice(a.kind.length + 1), a.root));
    },
    find: (r) => o.moved?.[`${r.kind}:${r.id}`] ?? { k: 'same' },
  };
  return tree;
}
