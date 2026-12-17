// rc5 #1 창과 탭 (S9a 걸음 0 §1 · 검토 S7-63): the 작업판 are gone — a tab is one analysis window. Each window keeps its
// own place under its own key `win.<id>.place` (never in its head — a pin and a move do not overwrite each other) and the
// order is the window's `ord` — there is no list of tabs (two browser windows merged by 'the later wins' per key can
// never drop a window or put it in two places). A host keeps only the tab in use (`host.<h>.tab`) and its arrangement
// (`host.<h>.arr`). Pure functions from the workspace to the changes an act makes; what is drawn (the tab row, the
// arranged ones) is derived here and never written back while reading (S9a §1-1 — two frames must not fix each other).
import { K, type Change } from './model';
import type { Workspace } from './view';
import type { Binding, TargetSet } from '../targets/types';

export type Rect = { x: number; y: number; w: number; h: number };
export type At = 'tab' | 'float' | 'min' | 'out';
export type PlaceOf = {
  /** the frame this window belongs to — exactly one */ host: string;
  at: At;
  /** the order of the tab row · the minimized row · the arrangement's cells — one number for all */ ord: number;
  /** a floating window's place and size — kept while it is a tab or minimized (it comes back to it) */ rect?: Rect;
  /** front to back among the floating ones (the larger in front) */ z?: number;
  /** in the host's arrangement (its cell = its rank by ord) — `rect` is not used meanwhile */ arr?: true;
  /** minimized · out: the state it goes back to */ was?: 'tab' | 'float';
  out?: { by: string; rect?: Rect };
};
export type Arr = { how: 'tile' | 'side' | 'stack'; cols?: number[]; rows?: number[]; /** tile: this many columns (rc5 #2 — columns = groups · rows = analyses) */ across?: number };

/** S7-61b: a mixed pick split side by side — four at most. */
export const SIDE_MAX = 4;
/** The most cells an arrangement draws (3 × 3) — the rest stay tabs (said). */
export const ARR_MAX = 9;

type W = Workspace;
const placeOf = (w: W, id: string): PlaceOf | null => (w.windows[id]?.place ?? null) as PlaceOf | null;
const byOrd = (w: W) => (a: string, b: string) => (placeOf(w, a)!.ord - placeOf(w, b)!.ord) || (a < b ? -1 : a > b ? 1 : 0);
const mine = (w: W, host: string) => Object.keys(w.windows).filter((id) => placeOf(w, id)?.host === host && typeof placeOf(w, id)?.ord === 'number');

/** The tab row of a frame, in order. */
export const tabsOf = (w: W, host: string): string[] => mine(w, host).filter((id) => placeOf(w, id)!.at === 'tab').sort(byOrd(w));
/** The arranged windows (the host's arrangement — a window whose host has none floats freely). */
export const arrangedOf = (w: W, host: string): string[] => (arrOf(w, host) ? mine(w, host).filter((id) => placeOf(w, id)!.at === 'float' && placeOf(w, id)!.arr).sort(byOrd(w)) : []);
/** The freely floating ones, back to front. */
export const floatsOf = (w: W, host: string): string[] => {
  const a = new Set(arrangedOf(w, host));
  return mine(w, host).filter((id) => placeOf(w, id)!.at === 'float' && !a.has(id)).sort((x, y) => ((placeOf(w, x)!.z ?? 0) - (placeOf(w, y)!.z ?? 0)) || byOrd(w)(x, y));
};
export const minsOf = (w: W, host: string): string[] => mine(w, host).filter((id) => placeOf(w, id)!.at === 'min').sort(byOrd(w));
export const outsOf = (w: W, host: string): string[] => mine(w, host).filter((id) => placeOf(w, id)!.at === 'out').sort(byOrd(w));
/** Every window of the frame in the one order (the window list · the next and previous window). */
export const allOf = (w: W, host: string): string[] => mine(w, host).sort(byOrd(w));
export const arrOf = (w: W, host: string): Arr | null => {
  const a = w.hosts[host]?.arr as Arr | undefined;
  return a && (a.how === 'tile' || a.how === 'side' || a.how === 'stack') ? a : null;
};
/** The tab shown: the one written if it is a tab of this frame, else the last tab (read only — never written here). */
export function shownTab(w: W, host: string): string | null {
  const tabs = tabsOf(w, host);
  const t = w.hosts[host]?.tab;
  return typeof t === 'string' && tabs.includes(t) ? t : tabs[tabs.length - 1] ?? null;
}
/** S7-73 §2 ①: the window in sight when none is in use — the first arranged one, else the tab shown (read only). */
export const seenOf = (w: W, host: string): string | null => arrangedOf(w, host)[0] ?? shownTab(w, host);

const put = (id: string, p: PlaceOf | null): Change => ({ key: K.winPlace(id), value: p });
const tabIs = (host: string, id: string | null): Change => (id ? { key: K.hostTab(host), value: id } : { key: K.hostTab(host), gone: true });
const topOrd = (w: W, host: string) => Math.max(0, ...mine(w, host).map((id) => placeOf(w, id)!.ord));
const topZ = (w: W, host: string) => Math.max(0, ...mine(w, host).map((id) => placeOf(w, id)!.z ?? 0));

/** The ord right after `after` in `row` (the middle to its right neighbour — the end: +1). A gap too narrow: the row is
 *  numbered 1 … n again in the same act (rare — `renum` holds those changes). */
function ordAfter(w: W, row: string[], after: string | null, host: string): { ord: number; renum: Change[] } {
  const i = after ? row.indexOf(after) : -1;
  if (i < 0) return { ord: topOrd(w, host) + 1, renum: [] };
  const a = placeOf(w, row[i])!.ord, b = i + 1 < row.length ? placeOf(w, row[i + 1])!.ord : null;
  if (b == null) return { ord: Math.max(a, topOrd(w, host)) + 1, renum: [] };
  if (b - a > 1e-6) return { ord: (a + b) / 2, renum: [] };
  const renum = row.map((id, k) => put(id, { ...placeOf(w, id)!, ord: (k + 1) * 2 }));
  return { ord: (i + 1) * 2 + 1, renum };
}

export type Opened = { changes: Change[]; win: string; arranged?: boolean };

/**
 * Open a window of `kind` in `host`: a tab right of the tab in use (shown), or — the frame arranged (even with none in it
 * yet) — a cell of the arrangement while it has room (else a tab). The window follows `group` and its binding.
 */
export function openWindow(w: W, o: { host: string; kind: string; group: string; binding?: Binding; win: string }): Opened {
  const head = { kind: o.kind, group: o.group, binding: o.binding ?? { set: 'follow', pick: 'all' } };
  const arr = arrangedOf(w, o.host);
  if (arrOf(w, o.host) && arr.length < ARR_MAX) { // (an arrangement chosen before any window: the windows opened take its cells)
    return { changes: [{ key: K.win(o.win), value: head }, put(o.win, { host: o.host, at: 'float', arr: true, ord: topOrd(w, o.host) + 1 })], win: o.win, arranged: true };
  }
  const tabs = tabsOf(w, o.host);
  const { ord, renum } = ordAfter(w, tabs, shownTab(w, o.host), o.host);
  return { changes: [...renum, { key: K.win(o.win), value: head }, put(o.win, { host: o.host, at: 'tab', ord }), tabIs(o.host, o.win)], win: o.win };
}

/** U-172 ②: the analysis run again — the open window of that kind following the pick comes forward (no new window). The
 *  window in use first, then the frame's order. null: none (open a new one). */
export function frontOf(w: W, o: { host: string; kind: string; focused?: string | null }): string | null {
  const can = allOf(w, o.host).filter((id) => w.windows[id].kind === o.kind && (w.windows[id].binding?.set ?? 'follow') === 'follow' && placeOf(w, id)!.at !== 'out');
  return o.focused && can.includes(o.focused) ? o.focused : can[0] ?? null;
}
/** Bring a window forward: a tab is shown · a minimized one comes back · a floating one to the front. */
export function front(w: W, o: { host: string; win: string }): Change[] {
  const p = placeOf(w, o.win);
  if (!p) return [];
  if (p.at === 'tab') return shownTab(w, o.host) === o.win ? [] : [tabIs(o.host, o.win)];
  if (p.at === 'min') return restore(w, o);
  if (p.at === 'float' && !p.arr) return raise(w, o);
  return [];
}
/** A tab shown (pressed). The frame arranged (its cells cover the main area): the tab joins the arrangement — or, no room
 *  (`room` cells), floats in front. */
export function pickTab(w: W, o: { host: string; win: string; room?: number }): Change[] {
  const p = placeOf(w, o.win);
  if (p?.at !== 'tab') return [];
  const arr = arrangedOf(w, o.host);
  if (arrOf(w, o.host) && arr.length) {
    const next = nextShown(w, o.host, o.win);
    if (arr.length < Math.min(ARR_MAX, o.room ?? ARR_MAX)) return [put(o.win, { ...p, at: 'float', arr: true, ord: topOrd(w, o.host) + 1 }), tabIs(o.host, next)];
    return toFloat(w, { host: o.host, win: o.win });
  }
  return shownTab(w, o.host) !== o.win ? [tabIs(o.host, o.win)] : [];
}

/** The tab to show when `win` leaves the tab row: its right neighbour, else its left one, else none. */
function nextShown(w: W, host: string, win: string): string | null {
  const tabs = tabsOf(w, host), i = tabs.indexOf(win);
  if (shownTab(w, host) !== win) return shownTab(w, host);
  return tabs[i + 1] ?? tabs[i - 1] ?? null;
}

/**
 * Close windows: their head · options · view · own values · place go (tombstones), with their pin copy, and the target
 * sets and the sync groups that only they used (never `keep` — e.g. the explorer's group) — what closing a 작업판 did
 * (S9a §1-2: nothing is left behind now that the windows close one by one). The tab shown moves to a neighbour.
 */
export function closeWindows(w: W, o: { host: string; wins: string[]; keep?: string[] }): Change[] {
  const wins = new Set(o.wins.filter((id) => w.windows[id]));
  if (!wins.size) return [];
  const out: Change[] = [];
  for (const id of wins) {
    out.push({ key: K.win(id), gone: true }, { key: K.winOpt(id), gone: true }, { key: K.winView(id), gone: true }, { key: K.winPlace(id), gone: true });
    for (const k of Object.keys(w.windows[id]?.own ?? {})) out.push({ key: K.winOwn(id, k), gone: true });
  }
  const left = Object.entries(w.windows).filter(([id]) => !wins.has(id)).map(([, h]) => h);
  const keep = new Set(o.keep ?? []);
  const usedGroups = new Set(left.map((h) => h.group)), usedSets = new Set(left.map((h) => h.binding?.set).filter((s): s is string => !!s && s !== 'follow'));
  for (const id of wins) {
    const h = w.windows[id];
    const s = h.binding?.set;
    if (s && s !== 'follow' && !usedSets.has(s) && w.sets[s]) { out.push({ key: K.set(s), gone: true }); usedSets.add(s); }
    const g = h.group;
    if (g && !keep.has(g) && !usedGroups.has(g) && w.groups[g]) {
      out.push({ key: K.groupTarget(g), gone: true }, { key: K.back(g), gone: true });
      for (const k of Object.keys(w.groups[g].view)) out.push({ key: K.groupView(g, k), gone: true });
      for (const k of Object.keys(w.groups[g].pos)) out.push({ key: K.groupPos(g, k), gone: true });
      usedGroups.add(g);
    }
  }
  const shown = shownTab(w, o.host);
  if (shown && wins.has(shown)) {
    const tabs = tabsOf(w, o.host).filter((id) => !wins.has(id) || id === shown);
    const i = tabs.indexOf(shown);
    const next = [...tabs.slice(i + 1), ...tabs.slice(0, i).reverse()].find((id) => !wins.has(id)) ?? null;
    out.push(tabIs(o.host, next));
  }
  if (arrOf(w, o.host) && !arrangedOf(w, o.host).some((id) => !wins.has(id))) out.push({ key: K.hostArr(o.host), gone: true }); // (the last arranged one: the arrangement ends)
  return out;
}
export const closeWindow = (w: W, o: { host: string; win: string; keep?: string[] }): Change[] => closeWindows(w, { host: o.host, wins: [o.win], keep: o.keep });
/** 다른 창 모두 닫기 — every window of the frame but `win`. */
export const closeOthers = (w: W, o: { host: string; win: string; keep?: string[] }): Change[] => closeWindows(w, { host: o.host, wins: allOf(w, o.host).filter((id) => id !== o.win), keep: o.keep });

/** A tab dragged in the row: put before `before` (null: at the end). Only its own key is written. */
export function reorder(w: W, o: { host: string; win: string; before: string | null }): Change[] {
  const p = placeOf(w, o.win);
  if (!p) return [];
  const row = (p.at === 'float' && p.arr ? arrangedOf(w, o.host) : p.at === 'min' ? minsOf(w, o.host) : tabsOf(w, o.host)).filter((id) => id !== o.win);
  const j = o.before ? row.indexOf(o.before) : row.length;
  if (j < 0) return [];
  const prev = j > 0 ? row[j - 1] : null;
  if (j === 0) {
    const first = row[0];
    const ord = first ? placeOf(w, first)!.ord - 1 : 1;
    return p.ord === ord ? [] : [put(o.win, { ...p, ord })];
  }
  const { ord, renum } = ordAfter(w, row, prev, o.host);
  return [...renum, put(o.win, { ...p, ord })];
}

/** A tab → a floating window (its last rect, else `rect`), in front; the shown tab moves to a neighbour. */
export function toFloat(w: W, o: { host: string; win: string; rect?: Rect }): Change[] {
  const p = placeOf(w, o.win);
  if (!p || p.at === 'float' || p.at === 'out') return [];
  const next = nextShown(w, o.host, o.win);
  const { arr: _a, was: _w, ...rest } = p; void _a; void _w;
  return [put(o.win, { ...rest, at: 'float', rect: o.rect ?? p.rect, z: topZ(w, o.host) + 1 }), ...(p.at === 'tab' ? [tabIs(o.host, next)] : [])];
}
/** A floating (or arranged · minimized) window → a tab, shown (its rect kept for the next time). */
export function toTab(w: W, o: { host: string; win: string; before?: string | null }): Change[] {
  const p = placeOf(w, o.win);
  if (!p || p.at === 'tab') return [];
  const { arr: _a, was: _w, out: _o, ...rest } = p; void _a; void _w; void _o;
  const tabs = tabsOf(w, o.host);
  const { ord, renum } = o.before !== undefined ? { ord: o.before ? placeOf(w, o.before)!.ord - 1e-3 : topOrd(w, o.host) + 1, renum: [] as Change[] } : ordAfter(w, tabs, shownTab(w, o.host), o.host);
  const out = [...renum, put(o.win, { ...rest, at: 'tab', ord }), tabIs(o.host, o.win)];
  if (p.arr && arrangedOf(w, o.host).length === 1) out.push({ key: K.hostArr(o.host), gone: true });
  return out;
}
/** Minimize: to the minimized row (it remembers what it was). */
export function minimize(w: W, o: { host: string; win: string }): Change[] {
  const p = placeOf(w, o.win);
  if (!p || p.at === 'min' || p.at === 'out') return [];
  const out: Change[] = [put(o.win, { ...p, at: 'min', was: p.at === 'tab' ? 'tab' : 'float' })];
  if (p.at === 'tab') out.push(tabIs(o.host, nextShown(w, o.host, o.win)));
  return out;
}
/** Back from the minimized row to what it was (a tab: shown · floating: in front). */
export function restore(w: W, o: { host: string; win: string }): Change[] {
  const p = placeOf(w, o.win);
  if (!p || p.at !== 'min') return [];
  const { was, ...rest } = p;
  if (was === 'float') return [put(o.win, { ...rest, at: 'float', z: topZ(w, o.host) + 1 })];
  return [put(o.win, { ...rest, at: 'tab' }), tabIs(o.host, o.win)];
}
/** A floating window to the front (none when it is already). */
export function raise(w: W, o: { host: string; win: string }): Change[] {
  const p = placeOf(w, o.win);
  if (!p || p.at !== 'float') return [];
  const top = topZ(w, o.host);
  return (p.z ?? 0) === top && floatsOf(w, o.host).slice(-1)[0] === o.win ? [] : [put(o.win, { ...p, z: top + 1 })];
}
/** A floating window moved or sized (one act when let go) — taken out of the arrangement if it was in it. */
export function setRect(w: W, o: { host: string; win: string; rect: Rect }): Change[] {
  const p = placeOf(w, o.win);
  if (!p || p.at !== 'float') return [];
  const { arr: _a, ...rest } = p; void _a;
  const out = [put(o.win, { ...rest, rect: o.rect, z: topZ(w, o.host) + 1 })];
  if (p.arr && arrangedOf(w, o.host).length === 1) out.push({ key: K.hostArr(o.host), gone: true });
  return out;
}

/** 창 배열: the tabs and the floating windows (not the minimized) into the arrangement `how`, in the frame's order — at
 *  most `max` (the room the main area has for the kinds' smallest bodies — the frame measures it); the rest stay tabs. */
export function arrange(w: W, o: { host: string; how: Arr['how']; max?: number; first?: string | null }): { changes: Change[]; left: number } {
  const max = Math.max(1, Math.min(ARR_MAX, o.max ?? ARR_MAX));
  const can = allOf(w, o.host).filter((id) => { const a = placeOf(w, id)!.at; return a === 'tab' || a === 'float'; });
  // (the arranged ones keep their cells first, then the tab shown, then the rest in order)
  const arr = arrangedOf(w, o.host), shown = o.first ?? shownTab(w, o.host);
  const order = [...arr, ...(shown && !arr.includes(shown) && can.includes(shown) ? [shown] : []), ...can.filter((id) => !arr.includes(id) && id !== shown)];
  const take = order.slice(0, max);
  const was = arrOf(w, o.host);
  const out: Change[] = [{ key: K.hostArr(o.host), value: { how: o.how, ...(was?.how === o.how && was.cols ? { cols: was.cols } : {}), ...(was?.how === o.how && was.rows ? { rows: was.rows } : {}) } }];
  for (const id of take) { const p = placeOf(w, id)!; if (!(p.at === 'float' && p.arr)) { const { was: _w, ...rest } = p; void _w; out.push(put(id, { ...rest, at: 'float', arr: true })); } }
  // (S7-71 §2 b: fewer cells than were arranged — the rest go back to tabs, never left arranged out of sight)
  for (const id of arr) if (!take.includes(id)) { const { arr: _a, ...rest } = placeOf(w, id)!; void _a; out.push(put(id, { ...rest, at: 'tab' })); }
  const tabs = [...tabsOf(w, o.host), ...arr.filter((id) => !take.includes(id))].filter((id) => !take.includes(id));
  if (tabs.length) out.push(tabIs(o.host, tabs.includes(shownTab(w, o.host) ?? '') ? shownTab(w, o.host) : tabs[0]));
  return { changes: out, left: order.length - take.length };
}
/** S7-71 §3 ①: these windows (in this order) arranged `how` — the others arranged before go back to tabs. */
export function arrangeThese(w: W, o: { host: string; wins: string[]; how: Arr['how'] }): Change[] {
  const wins = o.wins.filter((id) => placeOf(w, id) && placeOf(w, id)!.host === o.host);
  if (!wins.length) return [];
  const out: Change[] = [];
  for (const id of arrangedOf(w, o.host)) if (!wins.includes(id)) { const { arr: _a, ...rest } = placeOf(w, id)!; void _a; out.push(put(id, { ...rest, at: 'tab' })); }
  const top = topOrd(w, o.host);
  wins.forEach((id, i) => { const { was: _w, ...rest } = placeOf(w, id)!; void _w; out.push(put(id, { ...rest, at: 'float', arr: true, ord: top + 1 + i })); });
  out.push({ key: K.hostArr(o.host), value: { how: o.how } });
  const tabs = tabsOf(w, o.host).filter((id) => !wins.includes(id));
  if (tabs.length) out.push(tabIs(o.host, tabs.includes(shownTab(w, o.host) ?? '') ? shownTab(w, o.host) : tabs[0]));
  return out;
}
/** 모두 탭으로: the arrangement ends — its windows (and the floating ones) become tabs in their order. */
export function unarrange(w: W, o: { host: string }): Change[] {
  const back = [...arrangedOf(w, o.host), ...floatsOf(w, o.host)];
  const out: Change[] = arrOf(w, o.host) ? [{ key: K.hostArr(o.host), gone: true }] : [];
  for (const id of back) { const { arr: _a, ...rest } = placeOf(w, id)!; void _a; out.push(put(id, { ...rest, at: 'tab' })); }
  if (back.length) out.push(tabIs(o.host, back[0]));
  return out;
}
/** The arrangement's cuts (the column and row shares — none: even). */
export function setCuts(w: W, o: { host: string; cols?: number[]; rows?: number[] }): Change[] {
  const a = arrOf(w, o.host);
  if (!a) return [];
  const fit = (xs?: number[]) => (xs?.length ? xs.map((v) => Math.round(Math.min(0.9, Math.max(0.1, Number.isFinite(v) ? v : 0.5)) * 1000) / 1000) : undefined);
  const cols = fit(o.cols), rows = fit(o.rows);
  const next: Arr = { how: a.how, ...(cols ? { cols } : {}), ...(rows ? { rows } : {}), ...(a.across ? { across: a.across } : {}) };
  return JSON.stringify(next) === JSON.stringify(a) ? [] : [{ key: K.hostArr(o.host), value: next }];
}

/**
 * F2 ⑤ → rc5: what a kind refuses as mixed, one window per set side by side — the frame arranged 'side' with these
 * windows only (an arrangement before goes back to tabs — S7-63 Q2), in ONE act: the sets first, then the windows (each
 * bound to its set · all in the one new sync group · `link` = the keys each keeps to itself), the places last.
 */
export function openSide(w: W, o: { host: string; kind: string; group: string; sets: TargetSet[]; wins: string[]; link?: Record<string, boolean>; /** the rows the main area holds (S7-71 §1 ①) */ rows?: number }): Change[] {
  const n = o.sets.length;
  if (!n || n > SIDE_MAX || o.wins.length !== n) return [];
  const out: Change[] = o.sets.map((s) => ({ key: K.set(s.id), value: s }));
  o.sets.forEach((s, i) => out.push({ key: K.win(o.wins[i]), value: { kind: o.kind, group: o.group, binding: { set: s.id, pick: 'all' }, ...(o.link && Object.keys(o.link).length ? { link: o.link } : {}) } }));
  const before = arrangedOf(w, o.host);
  // (rc5 #2 · rc5 #2 걸음 0 §2-2 ② ③: the arrangement holds analyses split by the same groups — rows of n, one per analysis —
  //  this analysis is one row more: columns = groups · rows = analyses; else the arrangement before goes back to tabs — Q2)
  const key = (set: TargetSet | undefined) => (set ? set.members.map((m) => `${m.root}|${m.kind}|${m.id}`).join(',') : '');
  const parts = o.sets.map(key), rowsOf = before.length % n === 0 ? before.length / n : 0;
  const same = rowsOf > 0 && rowsOf * n + n <= ARR_MAX && rowsOf + 1 <= (o.rows ?? ARR_MAX) && before.every((id, i) => key(w.sets[w.windows[id]?.binding?.set ?? '']) === parts[i % n]);
  if (!same) for (const id of before) { const { arr: _a, ...rest } = placeOf(w, id)!; void _a; out.push(put(id, { ...rest, at: 'tab' })); }
  const top = topOrd(w, o.host);
  o.wins.forEach((id, i) => out.push(put(id, { host: o.host, at: 'float', arr: true, ord: top + 1 + i })));
  out.push({ key: K.hostArr(o.host), value: same ? { how: 'tile', across: n } : { how: 'side' } });
  return out;
}

/** A window to another frame (another browser tab — `?take=`): the end of its tab row there. */
export function moveHost(w: W, o: { win: string; to: string }): Change[] {
  const p = placeOf(w, o.win);
  if (!w.windows[o.win] || p?.host === o.to) return [];
  const out: Change[] = [];
  if (p && p.at === 'tab' && shownTab(w, p.host) === o.win) out.push(tabIs(p.host, nextShown(w, p.host, o.win)));
  if (p?.arr && arrangedOf(w, p.host).length === 1) out.push({ key: K.hostArr(p.host), gone: true });
  out.push(put(o.win, { host: o.to, at: 'tab', ord: topOrd(w, o.to) + 1 }), tabIs(o.to, o.win));
  return out;
}

/** G9 §1 (`sepTabs`): the most windows a separate window holds — one more: '탭이 많음 — 새 별도 창으로'. */
export const SEP_MAX = 9;
const rectOf = (v: unknown): Rect | null => {
  const r = v as Partial<Rect> | null;
  return r && [r.x, r.y, r.w, r.h].every((n) => typeof n === 'number' && Number.isFinite(n)) && r.w! > 0 && r.h! > 0 ? { x: r.x!, y: r.y!, w: r.w!, h: r.h! } : null;
};
/** G9 §1: the open separate windows other than `me` — a host that wrote its screen rect (`host.<h>.at`) and still holds a
 *  window (a closed one sent its windows home) — with its first tab and how many it holds, in host order (read only). */
export function sepHosts(w: W, me: string): { host: string; first: string; n: number; at: Rect }[] {
  return Object.keys(w.hosts).filter((h) => h !== me).sort().flatMap((h) => {
    const at = rectOf(w.hosts[h]?.at), all = allOf(w, h);
    if (!at || !all.length) return [];
    return [{ host: h, first: tabsOf(w, h)[0] ?? all[0], n: all.length, at }];
  });
}
/** G9 §1 ②: the separate window (not `me`) whose screen rect holds the screen point — null: none (a new one opens). */
export function sepHit(w: W, o: { me: string; sx: number; sy: number }): string | null {
  const hit = sepHosts(w, o.me).find(({ at }) => o.sx >= at.x && o.sx < at.x + at.w && o.sy >= at.y && o.sy < at.y + at.h);
  return hit?.host ?? null;
}
/** G9 §1: a host can take one more window (under SEP_MAX). */
export const hasRoom = (w: W, host: string): boolean => allOf(w, host).length < SEP_MAX;
/** G9 §1: a separate window's screen rect — written only when it differs (none written: null). */
export function putHostAt(w: W, o: { host: string; at: Rect }): Change[] {
  const was = rectOf(w.hosts[o.host]?.at), r = { x: Math.round(o.at.x), y: Math.round(o.at.y), w: Math.round(o.at.w), h: Math.round(o.at.h) };
  return was && was.x === r.x && was.y === r.y && was.w === r.w && was.h === r.h ? [] : [{ key: K.hostAt(o.host), value: r }];
}
/** G9 §1 (the browser's ✕ of a separate window): all its windows to the end of `to`'s tab row in their order (the one shown
 *  there is the one shown here) — its tab · arrangement · screen rect go (it is no longer listed). One act. */
export function moveAllHost(w: W, o: { from: string; to: string }): Change[] {
  const wins = allOf(w, o.from);
  if (o.from === o.to) return [];
  const out: Change[] = [];
  let ord = topOrd(w, o.to);
  for (const id of wins) out.push(put(id, { host: o.to, at: 'tab', ord: ++ord }));
  const shown = shownTab(w, o.from) ?? wins[wins.length - 1];
  if (shown) out.push(tabIs(o.to, shown));
  if (w.hosts[o.from]?.tab !== undefined) out.push({ key: K.hostTab(o.from), gone: true });
  if (arrOf(w, o.from)) out.push({ key: K.hostArr(o.from), gone: true });
  if (w.hosts[o.from]?.at != null) out.push({ key: K.hostAt(o.from), gone: true });
  return out;
}

/** A window copied (새 창으로 복제): its head · options · view · own values under a new id, a tab right of the one in use. */
export function cloneWindow(w: W, o: { host: string; win: string; to: string }): Change[] {
  const x = w.windows[o.win];
  if (!x) return [];
  const { opt, view: v, own, place: _p, ...head } = x; void _p;
  const r = openWindow(w, { host: o.host, kind: head.kind, group: head.group, binding: head.binding, win: o.to });
  return [...r.changes.map((c) => (c.key === K.win(o.to) ? { ...c, value: { ...head } } : c)),
    ...(Object.keys(opt).length ? [{ key: K.winOpt(o.to), value: opt }] : []), ...(v ? [{ key: K.winView(o.to), value: v }] : []),
    ...Object.entries(own ?? {}).map(([k, val]) => ({ key: K.winOwn(o.to, k), value: val }))];
}

/**
 * A frame copied to a new frame (a duplicated browser tab that took a new id — review S4-6): its windows under new ids
 * (heads · options · view · own values · places), the tab shown and the arrangement too — the two frames never write
 * the same windows.
 */
export function cloneFrame(w: W, o: { from: string; to: string; newId: () => string }): Change[] {
  const out: Change[] = [];
  const map = new Map<string, string>();
  for (const win of allOf(w, o.from)) {
    const p = placeOf(w, win)!;
    if (p.at === 'out') continue;
    const id = o.newId();
    map.set(win, id);
    const { opt, view: v, own, place: _p, ...head } = w.windows[win]; void _p;
    out.push({ key: K.win(id), value: head }, put(id, { ...p, host: o.to }));
    if (Object.keys(opt).length) out.push({ key: K.winOpt(id), value: opt });
    if (v) out.push({ key: K.winView(id), value: v });
    for (const [k, x] of Object.entries(own ?? {})) out.push({ key: K.winOwn(id, k), value: x });
  }
  const shown = shownTab(w, o.from);
  if (shown && map.has(shown)) out.push(tabIs(o.to, map.get(shown)!));
  const a = arrOf(w, o.from);
  if (a) out.push({ key: K.hostArr(o.to), value: a });
  return out;
}

/** 걸음 3-4 (U-152): a window pinned — bound to a kept copy of the set (its members · current one · fence) · `null`: let go. */
export function pinWindow(w: W, o: { win: string; set: TargetSet | null; back?: string | null }): Change[] { // (back: unpinned, bound to that set again — X7)
  const h = w.windows[o.win]; if (!h) return [];
  const old = pinOf(w, o.win);
  return [...(o.set ? [{ key: K.set(o.set.id), value: o.set }] : old ? [{ key: K.set(old), gone: true as const }] : []),
    { key: K.win(o.win), value: { kind: h.kind, group: h.group, binding: { set: o.set?.id ?? o.back ?? 'follow', pick: 'all' }, ...(h.link ? { link: h.link } : {}) } }];
}
const pinOf = (w: W, win: string): string | null => { const s = w.windows[win]?.binding?.set; return s && w.sets[s]?.origin.how === 'pin' ? s : null; };
