// The board of a frame (docs/v070/arch/ARCH_01 6.1 `hosts[id].boards · active` · 6.7 · UI_04): boards as tabs, each a
// layout with four slots. Pure functions from the workspace to the changes an act makes — the frame sends them with
// `sync.act` (one act, one stamp). The smallest board for stage 4 step 2 ①: layouts one · two · four and tabs; the
// tree of splits and sizes comes with the first model window (ARCH_01 6.1 "칸의 나무").
import { K, type Change } from './model';
import type { Workspace } from './view';
import type { Binding, TargetSet } from '../targets/types';

export type Layout = 'one' | 'two' | 'four';
export type Board = { id: string; layout: Layout; slots: (string | null)[]; /** 5단계 차례 8 걸음 1: its own name (none: "작업판 n") */ name?: string;
  /** 걸음 2: where the splits sit — [left share, top share] (0.2 … 0.8; none: half and half) */ ratio?: [number, number] };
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
  const closed = new Set(w.hosts[host]?.closed ?? []); // (F1: a closed board stays closed — whoever wrote the list last)
  if (x && Array.isArray(x.list) && x.list.every(ok) && typeof x.active === 'string') {
    const list = x.list.filter((b) => !closed.has(b.id));
    if (list.length) return { list, active: list.some((b) => b.id === x.active) ? x.active : list[0].id };
  }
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

/** 5단계 차례 8 걸음 3: put a window elsewhere in this host — another slot of its board (the two change places) or another
 *  board (its first free slot; the layout grows; the board is shown). A full board takes none: `full`. */
export function placeWindow(w: Workspace, o: { host: string; win: string; board: string; slot?: number }): { changes: Change[]; full?: boolean } {
  const b = boardsOf(w, o.host);
  const at = slotOf(b, o.win);
  const to = b.list.find((x) => x.id === o.board);
  if (!at || !to) return { changes: [] };
  const headAt = (win: string, board: string, i: number): Change => {
    const h = w.windows[win];
    return { key: K.win(win), value: { kind: h.kind, group: h.group, binding: h.binding, ...(h.link ? { link: h.link } : {}), place: { host: o.host, board, slot: String(i) } } };
  };
  if (to.id === at.board.id) {
    if (o.slot == null || o.slot === at.i || o.slot < 0 || o.slot >= SHOWN[to.layout]) return { changes: [] };
    const slots = [...to.slots], other = slots[o.slot];
    slots[o.slot] = o.win; slots[at.i] = other;
    return { changes: [put(o.host, replace(b, { ...to, slots })), headAt(o.win, to.id, o.slot), ...(other ? [headAt(other, to.id, at.i)] : [])] };
  }
  let layout = to.layout;
  let j = to.slots.slice(0, SHOWN[layout]).findIndex((x) => !x);
  while (j < 0 && GROW[layout]) { layout = GROW[layout]!; j = to.slots.slice(0, SHOWN[layout]).findIndex((x) => !x); }
  if (j < 0) return { changes: [], full: true };
  const from = [...at.board.slots]; from[at.i] = null;
  const into = [...to.slots]; into[j] = o.win;
  const next = replace(replace(b, { ...at.board, slots: from }), { ...to, layout, slots: into });
  return { changes: [put(o.host, { ...next, active: to.id }), headAt(o.win, to.id, j)] };
}

/** Close a window: its head, options and view go (tombstones), its slot empties. */
export function closeWindow(w: Workspace, o: { host: string; win: string }): Change[] {
  const b = boardsOf(w, o.host);
  const at = slotOf(b, o.win);
  const out: Change[] = [{ key: K.win(o.win), gone: true }, { key: K.winOpt(o.win), gone: true }, { key: K.winView(o.win), gone: true }];
  for (const k of Object.keys(w.windows[o.win]?.own ?? {})) out.push({ key: K.winOwn(o.win, k), gone: true }); // (F2 ②)
  if (pinOf(w, o.win)) out.push({ key: K.set(pinOf(w, o.win)!), gone: true }); // (걸음 3-4: its pin copy — no one else uses it)
  if (at) {
    const slots = [...at.board.slots];
    slots[at.i] = null;
    out.push(put(o.host, replace(b, { ...at.board, slots })));
  }
  return out;
}

/**
 * F2 ⑤ (rc1 field · review S5-17): a new board with one window of `kind` per set, side by side — in ONE act: the sets
 * first, then the windows (each bound to its set · all in the one new sync group `group` · `link` = the keys each keeps to
 * itself), the board list last (a slot whose head has not come yet draws empty — a partial arrival is safe).
 */
export function openBoard(w: Workspace, o: { host: string; board: string; kind: string; group: string; sets: TargetSet[]; wins: string[]; link?: Record<string, boolean> }): Change[] {
  const n = o.sets.length;
  if (!n || n > SHOWN.four || o.wins.length !== n) return [];
  const b = boardsOf(w, o.host);
  const out: Change[] = o.sets.map((s) => ({ key: K.set(s.id), value: s }));
  o.sets.forEach((s, i) => out.push({ key: K.win(o.wins[i]), value: { kind: o.kind, group: o.group, binding: { set: s.id, pick: 'all' },
    ...(o.link && Object.keys(o.link).length ? { link: o.link } : {}), place: { host: o.host, board: o.board, slot: String(i) } } }));
  const slots = [0, 1, 2, 3].map((i) => (i < n ? o.wins[i] : null));
  out.push(put(o.host, { list: [...b.list, { id: o.board, layout: fitting(n), slots }], active: o.board }));
  return out;
}

/**
 * F1 (rc1 field · review S5-17): close a board — its windows go (head · options · view), and the target sets and the
 * sync groups that only they used (never `keep`, e.g. the explorer's group); the list loses it and another becomes
 * active; it is written closed (a stale list from another tab does not bring it back). The last board is not closed: null.
 */
/** The closed board ids kept (review S5-18 — ids are never used again, so the oldest can go). */
export const CLOSED_KEPT = 200;

export function closeBoard(w: Workspace, o: { host: string; board: string; keep?: string[] }): Change[] | null {
  const b = boardsOf(w, o.host);
  const board = b.list.find((x) => x.id === o.board);
  if (!board || b.list.length <= 1) return null;
  const wins = new Set(board.slots.filter((x): x is string => !!x));
  for (const [id, h] of Object.entries(w.windows)) if (h.place?.host === o.host && h.place?.board === o.board) wins.add(id);
  const out: Change[] = [];
  for (const id of wins) {
    out.push({ key: K.win(id), gone: true }, { key: K.winOpt(id), gone: true }, { key: K.winView(id), gone: true });
    for (const k of Object.keys(w.windows[id]?.own ?? {})) out.push({ key: K.winOwn(id, k), gone: true }); // (F2 ②)
  }
  const left = Object.entries(w.windows).filter(([id]) => !wins.has(id)).map(([, h]) => h);
  const keep = new Set(o.keep ?? []);
  const usedGroups = new Set(left.map((h) => h.group)), usedSets = new Set(left.map((h) => h.binding?.set).filter((s): s is string => !!s && s !== 'follow'));
  for (const id of wins) {
    const h = w.windows[id];
    if (!h) continue;
    const s = h.binding?.set;
    if (s && s !== 'follow' && !usedSets.has(s)) out.push({ key: K.set(s), gone: true });
    const g = h.group;
    if (g && !keep.has(g) && !usedGroups.has(g) && w.groups[g]) {
      out.push({ key: K.groupTarget(g), gone: true });
      for (const k of Object.keys(w.groups[g].view)) out.push({ key: K.groupView(g, k), gone: true });
      for (const k of Object.keys(w.groups[g].pos)) out.push({ key: K.groupPos(g, k), gone: true });
      usedGroups.add(g); // (once)
    }
  }
  const i = b.list.findIndex((x) => x.id === o.board);
  const list = b.list.filter((x) => x.id !== o.board);
  const active = b.active === o.board ? list[Math.max(0, i - 1)].id : b.active;
  out.push(put(o.host, { list, active }), { key: K.hostClosed(o.host), value: [...(w.hosts[o.host]?.closed ?? []), o.board].slice(-CLOSED_KEPT) });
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

/** 5단계 차례 8 걸음 1: name a board (its tab) — trimmed, at most 40 characters; empty: back to "작업판 n". */
export function renameBoard(w: Workspace, o: { host: string; board: string; name: string }): Change[] {
  const b = boardsOf(w, o.host);
  const board = b.list.find((x) => x.id === o.board);
  if (!board) return [];
  const name = o.name.trim().slice(0, 40);
  if ((board.name ?? '') === name) return [];
  const { name: _old, ...rest } = board; void _old;
  return [put(o.host, replace(b, name ? { ...rest, name } : rest))];
}

/** 5단계 차례 8 걸음 2: the board's splits — shares 0.2 … 0.8 (two places); half and half: none kept. */
export function setRatio(w: Workspace, o: { host: string; board: string; ratio: [number, number] }): Change[] {
  const b = boardsOf(w, o.host);
  const board = b.list.find((x) => x.id === o.board);
  if (!board) return [];
  const fit = (v: number) => Math.round(Math.min(0.8, Math.max(0.2, Number.isFinite(v) ? v : 0.5)) * 100) / 100;
  const r: [number, number] = [fit(o.ratio[0]), fit(o.ratio[1])];
  const half = r[0] === 0.5 && r[1] === 0.5;
  const was = board.ratio ?? [0.5, 0.5];
  if (was[0] === r[0] && was[1] === r[1]) return [];
  const { ratio: _old, ...rest } = board; void _old;
  return [put(o.host, replace(b, half ? rest : { ...rest, ratio: r }))];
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
      const { opt, view: v, own, ...head } = w.windows[win];
      out.push({ key: K.win(id), value: { ...head, place: { host: o.to, board: board.id, slot: String(i) } } });
      if (Object.keys(opt).length) out.push({ key: K.winOpt(id), value: opt });
      if (v) out.push({ key: K.winView(id), value: v });
      for (const [k, x] of Object.entries(own ?? {})) out.push({ key: K.winOwn(id, k), value: x }); // (F2 ②)
      return id;
    }),
  }));
  out.push(put(o.to, { list, active: b.active }));
  return out;
}

/** 걸음 3-4 (U-152): a window pinned — bound to a kept copy of the set (its members · current one · fence) · `null`: let go. */
export function pinWindow(w: Workspace, o: { win: string; set: TargetSet | null }): Change[] {
  const h = w.windows[o.win]; if (!h) return [];
  return [...(o.set ? [{ key: K.set(o.set.id), value: o.set }] : pinOf(w, o.win) ? [{ key: K.set(pinOf(w, o.win)!), gone: true as const }] : []), { key: K.win(o.win), value: { kind: h.kind, group: h.group, binding: { set: o.set?.id ?? 'follow', pick: 'all' }, ...(h.link ? { link: h.link } : {}), place: h.place } }];
}
const pinOf = (w: Workspace, win: string): string | null => { const s = w.windows[win]?.binding?.set; return s && w.sets[s]?.origin.how === 'pin' ? s : null; };
