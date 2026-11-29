// 7단계 차례 1 걸음 3-3 (S7_차례1_걸음0 §5 · S7_차례1_걸음3_걸음0 §2): the map A window's options — how the grid is drawn
// (the lines' order · hiding the empty lines (on at first) · hiding the lines of short cells only). None is a question to
// the server (calc: false — the answer is the same, the grid draws it otherwise); the colour is the share of rolls it came
// out in (the only one of map A — the other colours are the equipment × model grid's, 걸음 4).
import type { OptionDef } from '../core/windows/kind';
import type { View } from './eqgrid/order';

const T = (key: string) => `baro.opt.eqmap.${key}`;

export const EQMAP_OPTIONS: OptionDef[] = [
  { key: 'order', term: T('order'), scope: 'window', type: 'pick', toolsOne: true, initial: 'name', calc: false, onTarget: 'keep', place: { tools: 10, ribbon: true, menu: true },
    values: ['name', 'bad', 'n'].map((id) => ({ id, term: `baro.opt.eqmap.order.${id}` })) },
  { key: 'hideEmpty', term: T('hideEmpty'), scope: 'window', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { ribbon: true, detail: true } },
  { key: 'hideShort', term: T('hideShort'), scope: 'window', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { ribbon: true, detail: true, menu: true } },
];

/** 걸음 4-3 (설계 §8 'A 의 칸 Enter → 그 현상으로 지도 B'): the phenomenon a cell was entered on (the detail pane); 현상 지도 B
 *  carries it (kind.carry) when it opens from this window. The frame opens a kind without options; this is the way. */
export const PH7 = ['settle', 'radius', 'sway', 'cam_noise', 'jig', 'cam_flip', 'cam_step'];
export const EQMAP_CARRY: OptionDef = { key: 'colour', term: 'baro.opt.eqmap.carry', scope: 'window', type: 'pick', initial: 'settle', calc: false, onTarget: 'keep', place: { detail: true }, // (the detail pane — set by a cell entered, or by hand)
  values: PH7.map((id) => ({ id, term: `baro.eqmap.ph.${id}` })) };

/** The window's options → the grid's view (an unknown value → the first). */
export function viewOf(opt: Record<string, unknown>): View {
  const o = String(opt.order ?? 'name');
  return { order: o === 'bad' || o === 'n' ? o : 'name', hideEmpty: opt.hideEmpty !== false, hideShort: opt.hideShort === true, find: '', keepCols: true }; // (the phenomena in the server's order)
}
