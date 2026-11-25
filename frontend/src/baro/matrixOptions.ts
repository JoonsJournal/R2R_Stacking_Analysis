// 5단계 차례 3-가 걸음 3 (S5_차례3가_걸음0_매트릭스.md §2 — V070_13b A-1 의 25): the roll matrix window's options, by whose
// they are. The index is the cards' own (one value for the group — the cards and the matrix look at the same index) and the
// columns too (the cards follow). The overlay is "pick one" (none · main factor — rc8's only; 7단계 adds phenomena). Cell
// display and the colour range are the app's (rc8: ② ③ ④ share them). Not options: the equipment · model · rolls · bar
// (the target set), following (the frame's sync), the matrix's height · head width (the window), zoom · place (the group's
// view, kept per target), the legend (the detail pane), the stop rule and the edit mode (the old frame until stage 8 — U-128).
import type { OptionDef } from '../core/windows/kind';
import { METRIC } from './cardsOptions';

const T = (key: string) => `baro.opt.matrix.${key}`;
const v = (key: string, ids: string[]) => ids.map((id) => ({ id, term: `baro.opt.matrix.${key}.${id}` }));

/** The columns — the group's (the cards' 프로파일 비교 reads the same). */
export const COL: OptionDef = { key: 'col', term: T('col'), scope: 'group', type: 'pick', toolsOne: true, values: v('col', ['bar', 'cum', 'norm']), initial: 'bar', calc: true, onTarget: 'keep', place: { tools: 20, detail: true, menu: true } };

export const MATRIX_OPTIONS: OptionDef[] = [
  METRIC, COL,
  { key: 'overlay', term: T('overlay'), scope: 'window', type: 'pick', toolsOne: true, values: v('overlay', ['none', 'factor']), initial: 'factor', calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  { key: 'cell', term: T('cell'), scope: 'app', type: 'pick', values: v('cell', ['final', 'band']), initial: 'final', calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  { key: 'range', term: T('range'), scope: 'app', type: 'pick', values: v('range', ['auto', 'fixed', 'all']), initial: 'auto', calc: false, onTarget: 'keep', place: { detail: true } },
  { key: 'dim', term: T('dim'), scope: 'kind', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { detail: true } },
  { key: 'sort', term: T('sort'), scope: 'window', type: 'pick', values: v('sort', ['time', 'mean']), initial: 'time', calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  { key: 'onlySel', term: T('onlySel'), scope: 'window', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
];
