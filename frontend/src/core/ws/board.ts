// The board of a frame (docs/v070/arch/ARCH_01 6.1 `hosts[id].boards · active` · 6.7 · UI_04): boards as tabs, each a
// layout with four slots. Pure functions from the workspace to the changes an act makes — the frame sends them with
// `sync.act` (one act, one stamp). The smallest board for stage 4 step 2 ①: layouts one · two · four and tabs; the
// tree of splits and sizes comes with the first model window (ARCH_01 6.1 "칸의 나무").
import { K, type Change } from './model';
import type { Workspace } from './view';
import type { Binding } from '../targets/types';

export type Layout = 'one' | 'two' | 'four';
export type Board = { id: string; layout: Layout; slots: (string | null)[] };
export type Boards = { list: Board[]; active: string };

export const SHOWN: Record<Layout, number> = { one: 1, two: 2, four: 4 };
const GROW: Record<Layout, Layout | null> = { one: 'two', two: 'four', four: null };
const fitting = (n: number): Layout => (n <= 1 ? 'one' : n <= 2 ? 'two' : 'four');

const empty = (id: string): Board => ({ id, layout: 'one', slots: [null, null, null, null] });

/** The boards of a frame as kept, or the first board. A value of another shape is not trusted (a newer build). */
export function boardsOf(w: Workspace, host: string, first = 'b1'): Boards {
  const v = w.hosts[host]?.boards as unknown;
  const ok = (b: unknown): b is Board => !!b && typeof (b as Board).id === 'string' && Array.isArray((b as Board).slots) && (b as Board).layout in SHOWN;
  const x = v as Partial<Boards> | null;
  if (x && Array.isArray(x.list) && x.list.length && x.list.every(ok) && typeof x.active === 'string') return x as Boards;
  return { list: [empty(first)], active: first };
}

const put = (host: string, b: Boards): Change => ({ key: K.hostBoards(host), value: b });
const replace = (b: Boards, board: Board): Boards => ({ ...b, list: b.list.map((x) => (x.id === board.id ? board : x)) });

/** Where a window sits now (the board's slot that holds it). */
export function slotOf(b: Boards, win: string): { board: Board; i: number } | null {
  for (const board of b.list) { const i = board.slots.indexOf(win); if (i >= 0) return { board, i }; }
  return null;
}

export type Opened = { changes: Change[]; win: string; board: string; grew?: Layout; newBoard?: boolean };

/**
 * Open a window of `kind` in the active board: the first empty shown slot; else the layout grows (one → two → four);
 * a full four-slot board opens a new board tab (said by the frame). The window follows `group` and its binding.
 */
export function openWindow(w: Workspace, o: { host: string; kind: string; group: string; binding?: Binding; win: string; newBoard: string }): Opened {
  const b = boardsOf(w, o.host);
  let board = b.list.find((x) => x.id === b.active) ?? b.list[0];
  let grew: Layout | undefined;
  let made = false;
  let i = board.slots.slice(0, SHOWN[board.layout]).indexOf(null);
  if (i < 0 && GROW[board.layout]) {
    grew = GROW[board.layout]!;
    board = { ...board, layout: grew };
    i = board.slots.slice(0, SHOWN[board.layout]).indexOf(null);
  }
  let next: Boards;
  if (i < 0) { // full: a new board tab
    board = empty(o.newBoard);
    i = 0;
    made = true;
    next = { list: [...b.list, board], active: board.id };
  } else next = replace(b, board);
  const slots = [...board.slots];
  slots[i] = o.win;
  board = { ...board, slots };
  next = made ? { list: [...b.list, board], active: board.id } : replace(next, board);
  const head = { kind: o.kind, group: o.group, binding: o.binding ?? { set: 'follow', pick: 'all' }, place: { host: o.host, board: board.id, slot: String(i) } };
  return { changes: [{ key: K.win(o.win), value: head }, put(o.host, next)], win: o.win, board: board.id, ...(grew ? { grew } : {}), ...(made ? { newBoard: true } : {}) };
}

/** Move a window to another host — another browser tab's boards (structure test ②): its slot empties where it was, it
 *  takes the first free slot there (a new board when full); the same window — its options and view stay, its group too. */
export function moveWindow(w: Workspace, o: { win: string; to: string; newBoard: string }): Change[] {
  const head = w.windows[o.win];
  if (!head) return [];
  const out: Change[] = [];
  const from = head.place?.host ?? null;
  if (from === o.to) return out;
  const b = from ? boardsOf(w, from) : null;
  const at = b ? slotOf(b, o.win) : null;
  if (from && b && at) {
    const slots = [...at.board.slots];
    slots[at.i] = null;
    out.push(put(from, replace(b, { ...at.board, slots })));
  }
  const r = openWindow(w, { host: o.to, kind: head.kind, group: head.group, binding: head.binding, win: o.win, newBoard: o.newBoard });
  return [...out, ...r.changes];
}

/** Close a window: its head, options and view go (tombstones), its slot empties. */
export function closeWindow(w: Workspace, o: { host: string; win: string }): Change[] {
  const b = boardsOf(w, o.host);
  const at = slotOf(b, o.win);
  const out: Change[] = [{ key: K.win(o.win), gone: true }, { key: K.winOpt(o.win), gone: true }, { key: K.winView(o.win), gone: true }];
  if (at) {
    const slots = [...at.board.slots];
    slots[at.i] = null;
    out.push(put(o.host, replace(b, { ...at.board, slots })));
  }
  return out;
}

/**
 * Change a board's layout. Shrinking never hides a window: the windows beyond the shown slots go to a new board tab
 * (`newBoard` — said by the frame), packed first.
 */
export function setLayout(w: Workspace, o: { host: string; board: string; layout: Layout; newBoard: string }): { changes: Change[]; moved: string[] } {
  const b = boardsOf(w, o.host);
  const board = b.list.find((x) => x.id === o.board);
  if (!board) return { changes: [], moved: [] };
  const wins = board.slots.filter((x): x is string => !!x);
  const n = SHOWN[o.layout];
  const keep = wins.slice(0, n), moved = wins.slice(n);
  const pad = (xs: string[]) => [...xs, null, null, null, null].slice(0, 4) as (string | null)[];
  let list = b.list.map((x) => (x.id === board.id ? { ...board, layout: o.layout, slots: pad(keep) } : x));
  const changes: Change[] = [];
  // the kept windows packed to the front: their place follows (the slot is part of the head)
  for (const [i, win] of keep.entries()) {
    if (board.slots.indexOf(win) !== i) changes.push({ key: K.win(win), value: { ...w.windows[win], place: { host: o.host, board: board.id, slot: String(i) } } });
  }
  if (moved.length) {
    const nb: Board = { id: o.newBoard, layout: fitting(moved.length), slots: pad(moved) };
    list = [...list, nb];
    for (const [i, win] of moved.entries()) changes.push({ key: K.win(win), value: { ...w.windows[win], opt: undefined, view: undefined, place: { host: o.host, board: nb.id, slot: String(i) } } });
  }
  changes.push(put(o.host, { list, active: b.active }));
  return { changes: changes.map(clean), moved };
}

/** A new empty board tab, made the active one. */
export function addBoard(w: Workspace, o: { host: string; board: string }): Change[] {
  const b = boardsOf(w, o.host);
  return [put(o.host, { list: [...b.list, empty(o.board)], active: o.board })];
}

/** Show another board tab. */
export function pickBoard(w: Workspace, o: { host: string; board: string }): Change[] {
  const b = boardsOf(w, o.host);
  return b.list.some((x) => x.id === o.board) && b.active !== o.board ? [put(o.host, { ...b, active: o.board })] : [];
}

/** A window head without the parts that live under their own keys (opt · view). */
function clean(c: Change): Change {
  if (!c.value || typeof c.value !== 'object' || !('kind' in (c.value as object))) return c;
  const { opt: _o, view: _v, ...head } = c.value as Record<string, unknown>;
  void _o; void _v;
  return { ...c, value: head };
}

/**
 * A frame copied to a new frame (a duplicated tab that took a new id — review S4-6): its boards with new windows (the
 * heads, options and view copied under new ids), so the two frames never write the same windows or boards.
 */
export function cloneFrame(w: Workspace, o: { from: string; to: string; newId: () => string }): Change[] {
  const b = boardsOf(w, o.from);
  const map = new Map<string, string>();
  const out: Change[] = [];
  const list = b.list.map((board) => ({
    ...board,
    id: board.id,
    slots: board.slots.map((win, i) => {
      if (!win || !w.windows[win]) return null;
      const id = o.newId();
      map.set(win, id);
      const { opt, view: v, ...head } = w.windows[win];
      out.push({ key: K.win(id), value: { ...head, place: { host: o.to, board: board.id, slot: String(i) } } });
      if (Object.keys(opt).length) out.push({ key: K.winOpt(id), value: opt });
      if (v) out.push({ key: K.winView(id), value: v });
      return id;
    }),
  }));
  out.push(put(o.to, { list, active: b.active }));
  return out;
}
