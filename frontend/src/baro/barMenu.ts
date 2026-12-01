// 7단계 차례 0 걸음 1 (REVIEW_S7_1 §2 가 — G6 조건 ⑥): the quick menu of the nine Bar 분석 windows, as a table — by the place
// pressed (the body's empty space · a layer · a factor · a cell), in U-142's form: what was pressed (this layer · this factor ·
// this cell) → this bar → 넘겨 보기 ▸ → 넘기기 ▸ → the window's own (its options · commands — under one ▸) → the frame's
// window lines; 12 lines at most (U-129). Data only: the bodies
// do not ask for a menu yet — the next step wires it (the bodies' `menu` · the commands marked `make`).
export type BarPlace = 'empty' | 'layer' | 'factor' | 'cell';
/** The groups, in the order they come — the same in every window. */
export const BAR_MENU_ORDER = ['layer', 'factor', 'cell', 'bar', 'page', 'pass', 'own', 'frame'] as const;
export type BarMenuGroup = (typeof BAR_MENU_ORDER)[number];
export type BarMenuRow = {
  id: string; group: BarMenuGroup; term: string;
  /** The command it runs — one there is (`open.<kind>` · the frame's · the ribbon's old-frame line). */
  cmd?: string;
  /** A command to be made when the menu is wired (the body's handler of this id). */
  make?: true;
  /** A line with lines under it (▸): the commands under it; `kinds`: the other Bar 분석 kinds' open lines; `own`: the kind's
   *  own menu lines (its options' · its commands'). */
  sub?: string[] | 'kinds' | 'own';
  /** Only at these places (none: every place) · only where the frame gives it (`win.*` — the frame's rule, not the table's). */
  at?: BarPlace[];
  /** Left out in the window of this kind (it would open itself). */
  notIn?: string;
};

export const BAR_MENU_ROWS: BarMenuRow[] = [
  // this layer (the group's layer — its number)
  { id: 'layer.pick', group: 'layer', term: 'baro.barmenu.layer.pick', make: true },
  { id: 'layer.detail', group: 'layer', term: 'baro.barmenu.layer.detail', cmd: 'open.barlayer', notIn: 'barlayer' },
  { id: 'layer.fp', group: 'layer', term: 'baro.barmenu.layer.fp', cmd: 'open.fpchart', notIn: 'fpchart' },
  { id: 'layer.clear', group: 'layer', term: 'baro.barmenu.layer.clear', make: true },
  // this factor (요인 폭포's column — the group's, live)
  { id: 'factor.focus', group: 'factor', term: 'baro.barmenu.factor.focus', make: true },
  { id: 'factor.prof', group: 'factor', term: 'baro.barmenu.factor.prof', cmd: 'open.barprof' },
  // this cell (형상 지수: a bar × an index · FP 모두: a camera's column)
  { id: 'cell.bar', group: 'cell', term: 'baro.barmenu.cell.bar', make: true, notIn: 'barfpall' },
  { id: 'cell.copy', group: 'cell', term: 'baro.barmenu.cell.copy', make: true, notIn: 'barfpall' },
  { id: 'cell.fp', group: 'cell', term: 'baro.barmenu.cell.fp', cmd: 'open.fpchart', notIn: 'barindex' },
  // this bar
  { id: 'bar.detail', group: 'bar', term: 'core.menu.detail', cmd: 'detail.show' },
  { id: 'bar.copy', group: 'bar', term: 'core.menu.copy', cmd: 'copy.name' },
  { id: 'bar.open', group: 'bar', term: 'baro.barmenu.bar.open', sub: 'kinds' },
  // 넘겨 보기 ▸ (the bars picked, one at a time) · 넘기기 ▸ (up: this bar's roll — the level table's ↑)
  { id: 'menu.page', group: 'page', term: 'core.cmd.page', sub: ['win.pagePrev', 'win.pageNext'] },
  { id: 'menu.pass', group: 'pass', term: 'baro.barmenu.pass', sub: ['baro.go.roll', 'baro.go.cause'] },
  // the window's own lines under one ▸ (a kind with six options and three commands would pass 12 lines by itself)
  { id: 'menu.own', group: 'own', term: 'baro.barmenu.own', sub: 'own', at: ['empty'] },
  // the frame's window lines (the frame adds them: the place lines at the empty space, the options at every place)
  { id: 'win.swapNext', group: 'frame', term: 'core.cmd.winSwapNext', cmd: 'win.swapNext', at: ['empty'] },
  { id: 'win.clone', group: 'frame', term: 'core.cmd.winClone', cmd: 'win.clone', at: ['empty'] },
  { id: 'win.closeIt', group: 'frame', term: 'core.cmd.close', cmd: 'win.closeIt', at: ['empty'] },
  { id: 'win.closeOthers', group: 'frame', term: 'core.cmd.winCloseOthers', cmd: 'win.closeOthers', at: ['empty'] },
  { id: 'win.toBrowserTab', group: 'frame', term: 'core.cmd.winToTab', cmd: 'win.toBrowserTab', at: ['empty'] },
  { id: 'win.options', group: 'frame', term: 'core.cmd.winOptions', cmd: 'win.options' },
];

/** The places each of the nine has (what its body draws: every one its empty space; a layer where layers are drawn or named;
 *  a factor in the waterfall; a cell in the index table · the cameras' columns). */
export const BAR_MENU_PLACES: Record<string, BarPlace[]> = {
  bar3d: ['empty', 'layer'],
  barindex: ['empty', 'cell'],
  barlayer: ['empty', 'layer'],
  barconcl: ['empty', 'layer'],
  barcause: ['empty', 'factor', 'layer'],
  barprof: ['empty', 'layer'],
  baroverlap: ['empty', 'layer'],
  barfpall: ['empty', 'layer', 'cell'],
  fpchart: ['empty', 'layer'],
};
/** The most lines a menu shows (U-129). */
export const MENU_MAX = 12;

/** The lines of a kind's menu at a place, in order (top level — a ▸ line is one). `options`: the kind has options in the
 *  detail pane (the frame's "표시 옵션…" line) · `own`: it has menu lines of its own (its options' · its commands'). */
export function barMenu(kind: string, place: BarPlace, o: { options?: boolean; own?: boolean } = {}): BarMenuRow[] {
  if (!BAR_MENU_PLACES[kind]?.includes(place)) return [];
  const own = (g: BarMenuGroup) => g === place || !(['layer', 'factor', 'cell'] as string[]).includes(g);
  return BAR_MENU_ORDER.flatMap((g) => BAR_MENU_ROWS.filter((r) => r.group === g && own(g) && r.notIn !== kind && (!r.at || r.at.includes(place))
    && (r.id !== 'win.options' || o.options !== false) && (r.id !== 'menu.own' || o.own !== false)));
}
