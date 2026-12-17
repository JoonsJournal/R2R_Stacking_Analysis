// G9 §2 창 배치 저장 · 불러오기 (`layouts` — docs/v070_review/S8_rc9_step0_g9.md §2): a layout is which windows sit where
// and how — never their targets. One key per layout `layout.<id>` = { name, at, wins, arr, tab, outs } (one value, replaced
// whole — a new key family: an older build keeps it in its replica and storage and never reads it). Pure functions from the
// workspace to the changes an act makes; the frame measures the body and the kinds' smallest sizes and gives them here.
import { K, live, unpart, type Change, type Model } from './model';
import type { Workspace } from './view';
import { allOf, arrOf, sepHosts, shownTab, type Arr, type At, type PlaceOf, type Rect } from './place';

/** The most layouts kept (a tenth is refused — 배치 관리 removes one). */
export const LAYOUT_MAX = 9;
/** A window's head (core-win-head: 32 px) — what must stay in sight to be pressed. */
export const HEAD = 32;
/** How much of a head must be uncovered to count as seen (its icon · name · a place to grab). */
export const HEAD_SEEN = 64;

/** One window of a layout. `rect`: fractions (0 – 1) of the body — the floating place it has (or comes back to). */
export type LayoutWin = { kind: string; at: At; ord: number; rect?: Rect; z?: number; arr?: true; was?: 'tab' | 'float';
  /** its options and the view values it keeps to itself — given only to a window the load opens */
  opt?: Record<string, unknown>; own?: Record<string, unknown> };
/** A separate window of a layout: its screen rect (px) and its windows (tabs, in order) · the tab shown (an index). */
export type LayoutOut = { at: Rect; wins: LayoutWin[]; tab: number | null };
export type Layout = { name: string; /** saved (ms) */ at: number; wins: LayoutWin[]; arr: Arr | null; /** the tab shown — an index of `wins` */ tab: number | null; outs: LayoutOut[];
  /** the body it was saved in (px) — a load never stretches past it (an empty frame's body is taller: no tab row · no
   *  minimized row yet — the rects stretched by that, not kept). Older layouts have none: fractions of the body as before. */
  body?: Size };
export type Size = { w: number; h: number };

type W = Workspace;
const PRE = 'layout.';
export const layoutKey = (id: string): string => K.layout(id);

const isLayout = (v: unknown): v is Layout => {
  const l = v as Partial<Layout> | null;
  return !!l && typeof l.name === 'string' && typeof l.at === 'number' && Array.isArray(l.wins) && Array.isArray(l.outs);
};
/** The saved layouts, the most recent first (a value not of this shape is skipped — never removed). */
export function layoutsOf(m: Model): { id: string; layout: Layout }[] {
  const out: { id: string; layout: Layout }[] = [];
  for (const [k, e] of m) {
    if (!k.startsWith(PRE) || !live(e) || !isLayout(e.value)) continue;
    out.push({ id: unpart(k.slice(PRE.length)), layout: e.value });
  }
  return out.sort((a, b) => (b.layout.at - a.layout.at) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
/** A layout by its name (names are told apart without the blanks at either end). */
export const layoutNamed = (m: Model, name: string): { id: string; layout: Layout } | null => layoutsOf(m).find((x) => x.layout.name.trim() === name.trim()) ?? null;

const r4 = (v: number) => Math.round(v * 10000) / 10000;
const frac = (r: Rect, body: Size): Rect => ({ x: r4(r.x / body.w), y: r4(r.y / body.h), w: r4(r.w / body.w), h: r4(r.h / body.h) });
const winOf = (w: W, id: string, ord: number, body: Size, asTab?: boolean): LayoutWin => {
  const x = w.windows[id], p = x.place!;
  const lw: LayoutWin = { kind: x.kind, at: asTab ? 'tab' : p.at, ord };
  if (p.rect && body.w > 0 && body.h > 0) lw.rect = frac(p.rect, body);
  if (!asTab && p.z != null) lw.z = p.z;
  if (!asTab && p.arr) lw.arr = true;
  if (!asTab && p.was) lw.was = p.was;
  if (Object.keys(x.opt ?? {}).length) lw.opt = x.opt;
  if (x.own && Object.keys(x.own).length) lw.own = x.own;
  return lw;
};

/** 지금 배치 저장: this frame's windows (in its order) · its arrangement · the tab shown · the open separate windows (their
 *  screen rects and tabs). No target, no pin, no id — only kinds and places. */
export function capture(w: W, o: { host: string; body: Size; name: string; at: number }): Layout {
  const ids = allOf(w, o.host);
  const shown = shownTab(w, o.host);
  const outs: LayoutOut[] = sepHosts(w, o.host).map((h) => {
    const its = allOf(w, h.host), s = shownTab(w, h.host);
    return { at: h.at, wins: its.map((id, i) => winOf(w, id, i + 1, o.body, true)), tab: s ? its.indexOf(s) : null };
  });
  return { name: o.name.trim(), at: o.at, wins: ids.map((id, i) => winOf(w, id, i + 1, o.body)), arr: arrOf(w, o.host), tab: shown ? ids.indexOf(shown) : null, outs,
    ...(o.body.w > 0 && o.body.h > 0 ? { body: { w: o.body.w, h: o.body.h } } : {}) };
}

/** Save under a name: the same name replaces that layout (its id kept — the frame asked '바꿀까요' first) · a new name while
 *  LAYOUT_MAX are kept: refused ('full'). */
export function saveLayout(m: Model, o: { layout: Layout; newId: () => string }): { changes: Change[]; id: string; replaced: boolean } | 'full' {
  const same = layoutNamed(m, o.layout.name);
  if (!same && layoutsOf(m).length >= LAYOUT_MAX) return 'full';
  const id = same?.id ?? o.newId();
  return { changes: [{ key: layoutKey(id), value: o.layout }], id, replaced: !!same };
}
/** 배치 관리 › 이름 바꾸기 — another layout's name: refused ('taken') · empty: none. */
export function renameLayout(m: Model, o: { id: string; name: string }): Change[] | 'taken' {
  const e = m.get(layoutKey(o.id)), name = o.name.trim();
  if (!live(e) || !isLayout(e!.value) || !name) return [];
  const other = layoutNamed(m, name);
  if (other && other.id !== o.id) return 'taken';
  return e!.value.name === name ? [] : [{ key: layoutKey(o.id), value: { ...e!.value, name } }];
}
/** 배치 관리 › 지우기. */
export const dropLayout = (m: Model, id: string): Change[] => (live(m.get(layoutKey(id))) ? [{ key: layoutKey(id), gone: true }] : []);

/** The smallest a floating window is drawn (FloatBox's rule: 280 × 180 at least · the kind's body + head and tools). */
export const floatMin = (min?: Size): Size => ({ w: Math.max(280, min?.w ?? 0), h: Math.max(180, (min?.h ?? 0) + 96) });

/** Fractions back to the body: each at least its smallest size (never wider · taller than the body allows), pulled back
 *  inside the body. */
export function fitRect(f: Rect, body: Size, min?: Size): Rect {
  const m = floatMin(min);
  const w = Math.min(Math.max(m.w, f.w * body.w), Math.max(m.w, body.w)), h = Math.min(Math.max(m.h, f.h * body.h), Math.max(m.h, body.h));
  const x = Math.min(Math.max(0, f.x * body.w), Math.max(0, body.w - w)), y = Math.min(Math.max(0, f.y * body.h), Math.max(0, body.h - h));
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}

/** How much of a head (`i`'s top HEAD px) the windows in front leave uncovered (px along its width). */
function headSeen(i: Rect, front: Rect[]): number {
  let parts: [number, number][] = [[i.x, i.x + i.w]];
  for (const j of front) {
    if (!(j.y < i.y + HEAD && j.y + j.h > i.y)) continue; // (no vertical overlap with the head)
    const next: [number, number][] = [];
    for (const [a, b] of parts) {
      if (j.x >= b || j.x + j.w <= a) { next.push([a, b]); continue; }
      if (j.x > a) next.push([a, j.x]);
      if (j.x + j.w < b) next.push([j.x + j.w, b]);
    }
    parts = next;
  }
  return parts.reduce((n, [a, b]) => n + (b - a), 0);
}
/** The floating windows (back to front) whose heads the ones in front hide — none is the rule (§2: 겹쳐 가려 못 누르는 머리 0). */
export function hiddenHeads(rects: Rect[]): number[] {
  const out: number[] = [];
  rects.forEach((r, i) => { if (headSeen(r, rects.slice(i + 1)) < Math.min(HEAD_SEEN, r.w)) out.push(i); });
  return out;
}
/** Heads made seen: a window in front that hides one is moved down below that head (if the body has room) — still one
 *  hidden: all are stepped down and right from the corner (each head below the one behind it). Back to front. */
export function unhide(rects: Rect[], body: Size, mins: Size[]): Rect[] {
  const rs = rects.map((r) => ({ ...r }));
  for (let pass = 0; pass < rs.length * 2 && hiddenHeads(rs).length; pass++) {
    const i = hiddenHeads(rs)[0];
    for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j];
      if (!(b.y < a.y + HEAD && b.y + b.h > a.y && b.x < a.x + a.w && b.x + b.w > a.x)) continue;
      const y = a.y + HEAD + 4, h = Math.max(mins[j].h, Math.min(b.h, body.h - y));
      if (y + h <= body.h) rs[j] = { ...b, y, h };
    }
  }
  if (!hiddenHeads(rs).length) return rs;
  return rs.map((r, k) => {
    const x = Math.min(28 * k, Math.max(0, body.w - r.w)), y = Math.min((HEAD + 4) * k, Math.max(0, body.h - mins[k].h));
    return { x, y, w: Math.min(r.w, Math.max(mins[k].w, body.w - x)), h: Math.min(r.h, Math.max(mins[k].h, body.h - y)) };
  });
}

export type Loaded = {
  changes: Change[];
  /** this frame's windows of the layout, in its order (paired or new) */ wins: string[];
  /** the windows the load opened (the rest were open — moved only) */ opened: string[];
  /** the separate windows to open: their screen rect and the windows they take (already in this frame — tabs at its end) */ outs: { at: Rect; wins: string[]; tab: string | null }[];
};

/**
 * 불러오기 — nothing closes: each window of the layout (this frame's, then each separate window's, in order) takes the first
 * open window of this frame of its kind not taken yet (moved there — its head, so its target and 📌, untouched), else a new
 * window following `group` with the layout's options. The open windows not in the layout go to the end of the tab row as
 * tabs. Rects from fractions of `body` (each kind's smallest kept · inside the body · no head hidden); `room`: the cells the
 * body holds for the arrangement — the arranged ones past it become tabs. The separate windows' windows wait at the end of
 * the tab row until their window opens and takes them.
 */
export function applyLayout(w: W, o: { host: string; layout: Layout; body: Size; group: string; newId: () => string; min?: (kind: string) => Size | undefined; room?: number }): Loaded {
  const L = o.layout, pool = allOf(w, o.host), taken = new Set<string>();
  // (fractions of the smaller of the body now and the body saved in: the same screen keeps the same px — a smaller one shrinks)
  const sb = L.body && L.body.w > 0 && L.body.h > 0 ? L.body : null;
  const fb: Size = sb ? { w: Math.min(o.body.w, sb.w), h: Math.min(o.body.h, sb.h) } : o.body;
  const opened: string[] = [], out: Change[] = [];
  const take = (lw: LayoutWin): string => {
    const got = pool.find((id) => !taken.has(id) && w.windows[id].kind === lw.kind);
    if (got) { taken.add(got); return got; }
    const id = o.newId();
    opened.push(id); taken.add(id);
    const own = lw.own && Object.keys(lw.own).length ? lw.own : null;
    out.push({ key: K.win(id), value: { kind: lw.kind, group: o.group, binding: { set: 'follow', pick: 'all' }, ...(own ? { link: Object.fromEntries(Object.keys(own).map((k) => [k, false])) } : {}) } });
    if (lw.opt && Object.keys(lw.opt).length) out.push({ key: K.winOpt(id), value: lw.opt });
    for (const [k, v] of Object.entries(own ?? {})) out.push({ key: K.winOwn(id, k), value: v });
    return id;
  };
  const mainWins = [...L.wins].sort((a, b) => a.ord - b.ord);
  const ids = mainWins.map(take);
  const outIds = L.outs.map((x) => x.wins.map(take));
  // (the arrangement: as many arranged as the body holds — in their order — the rest become tabs)
  let cells = 0;
  const arrHere = !!L.arr && mainWins.some((x) => x.at === 'float' && x.arr);
  const places: PlaceOf[] = mainWins.map((lw, i) => {
    let at: At = lw.at === 'out' ? 'tab' : lw.at;
    let arr = at === 'float' && !!lw.arr && arrHere;
    if (arr && ++cells > Math.max(1, o.room ?? Infinity)) { arr = false; at = 'tab'; }
    const p: PlaceOf = { host: o.host, at, ord: i + 1 };
    if (lw.rect) p.rect = fitRect(lw.rect, fb, o.min?.(lw.kind));
    if (at === 'float' && !arr && lw.z != null) p.z = lw.z;
    if (arr) p.arr = true;
    if (at === 'min' && lw.was) p.was = lw.was;
    return p;
  });
  // (no head hidden: the free floating ones, back to front)
  const fl = places.map((p, i) => ({ p, i })).filter(({ p }) => p.at === 'float' && !p.arr && p.rect)
    .sort((a, b) => ((a.p.z ?? 0) - (b.p.z ?? 0)) || (a.i - b.i));
  const fixed = unhide(fl.map(({ p }) => p.rect!), o.body, fl.map(({ i }) => floatMin(o.min?.(mainWins[i].kind))));
  fl.forEach(({ p }, k) => { p.rect = fixed[k]; p.z = k + 1; });
  places.forEach((p, i) => out.push({ key: K.winPlace(ids[i]), value: p }));
  // (the open windows not in the layout · then the separate windows' ones: tabs at the end, in their order)
  let ord = places.length;
  const rest = pool.filter((id) => !taken.has(id));
  const tabOf = (was: PlaceOf | null | undefined): PlaceOf => { const p: PlaceOf = { host: o.host, at: 'tab', ord: ++ord }; if (was?.rect) p.rect = was.rect; return p; };
  for (const id of rest) out.push({ key: K.winPlace(id), value: tabOf(w.windows[id].place) });
  L.outs.forEach((x, k) => outIds[k].forEach((id, j) => {
    const lw = x.wins[j];
    out.push({ key: K.winPlace(id), value: tabOf(lw.rect ? { host: o.host, at: 'tab', ord: 0, rect: fitRect(lw.rect, fb, o.min?.(lw.kind)) } : w.windows[id]?.place) });
  }));
  // (the arrangement · the tab shown: the layout's — none of its tabs: the first tab after)
  const cuts = L.arr && cells ? L.arr : null;
  if (cuts) out.push({ key: K.hostArr(o.host), value: cuts });
  else if (arrOf(w, o.host)) out.push({ key: K.hostArr(o.host), gone: true });
  const tabs = places.map((p, i) => (p.at === 'tab' ? ids[i] : null)).filter((x): x is string => !!x).concat(rest, outIds.flat());
  const want = L.tab != null && places[L.tab]?.at === 'tab' ? ids[L.tab] : tabs[0] ?? null;
  out.push(want ? { key: K.hostTab(o.host), value: want } : { key: K.hostTab(o.host), gone: true });
  return { changes: out, wins: ids, opened, outs: L.outs.map((x, k) => ({ at: x.at, wins: outIds[k], tab: x.tab != null ? outIds[k][x.tab] ?? null : null })) };
}

/** What the keys of `changes` hold now — written back, the act is undone (a key that had none: gone). One step. */
export const before = (m: Model, changes: Change[]): Change[] => changes.map((c) => {
  const e = m.get(c.key);
  return e && !e.gone ? { key: c.key, value: e.value } : { key: c.key, gone: true as const };
});
