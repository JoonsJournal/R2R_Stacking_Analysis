// 5단계 차례 3-가 걸음 3 (S5_차례3가_걸음0_매트릭스.md §2 — V070_13b A-1 의 25): the roll matrix window's options, by whose
// they are. The index is the cards' own (one value for the group — the cards and the matrix look at the same index) and the
// columns too (the cards follow). The overlay is "pick one" (none · main factor — rc8's only; 7단계 adds phenomena). Cell
// display and the colour range are the app's (rc8: ② ③ ④ share them). Not options: the equipment · model · rolls · bar
// (the target set), following (the frame's sync), the matrix's height · head width (the window), zoom · place (the group's
// view, kept per target), the legend (the detail pane), the stop rule and the edit mode (the old frame until stage 8 — U-128).
import type { OptionDef } from '../core/windows/kind';
import { COL, METRIC } from './cardsOptions';
import { PH_B } from './eqgridOptions';

const T = (key: string) => `baro.opt.matrix.${key}`;
const v = (key: string, ids: string[]) => ids.map((id) => ({ id, term: `baro.opt.matrix.${key}.${id}` }));

export { COL }; // (the columns — the group's: kept with the index in cardsOptions, one object for the cards and the matrix)

export const MATRIX_OPTIONS: OptionDef[] = [
  METRIC, COL,
  { key: 'overlay', term: T('overlay'), scope: 'window', type: 'pick', toolsOne: true, values: v('overlay', ['none', 'factor', 'ph']), initial: 'factor', calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  // (7단계 차례 7 걸음 2 · R6: 겹치기 '현상' — which one (the timeline's values · words); the cells' colours stay as they are)
  { key: 'markPh', term: T('markPh'), scope: 'window', type: 'pick', values: PH_B.map((id) => ({ id, term: `baro.eqmap.ph.${id}` })), initial: 'settle', calc: false, onTarget: 'keep', place: { detail: true } },
  { key: 'cell', term: T('cell'), scope: 'app', type: 'pick', values: v('cell', ['final', 'band']), initial: 'final', calc: false, onTarget: 'keep', place: { detail: true } },
  { key: 'range', term: T('range'), scope: 'app', type: 'pick', values: v('range', ['auto', 'fixed', 'all']), initial: 'auto', calc: false, onTarget: 'keep', place: { detail: true } },
  { key: 'dim', term: T('dim'), scope: 'kind', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { detail: true } },
  { key: 'sort', term: T('sort'), scope: 'window', type: 'pick', values: v('sort', ['time', 'mean']), initial: 'time', calc: false, onTarget: 'keep', place: { detail: true } },
  // 3-나 걸음 3: a mixed pick's bands — equipment › model (first) · model › equipment (the window's; S5_차례3나 §1)
  { key: 'group', term: T('group'), scope: 'window', type: 'pick', values: v('group', ['eq', 'model']), initial: 'eq', calc: false, onTarget: 'keep', place: { detail: true } },
  { key: 'onlySel', term: T('onlySel'), scope: 'window', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { detail: true } }, // (in menus: three options only — 지수 · 겹치기 · 열 기준, NOTE_1125 8.5)
  { key: 'assume', term: 'baro.opt.assume', scope: 'window', initial: '', calc: false, onTarget: 'keep', place: {} }, // (만약 보기 ⑤: '{key}|{now·as·changed}' — set only by 만약 보기)
];
