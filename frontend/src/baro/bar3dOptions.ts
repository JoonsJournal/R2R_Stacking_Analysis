// 6단계 걸음 7 — 3D 보기's options, part 1 (S6_걸음0 §2): what the window body hands rc8's Bar3D (props) — rc8's BarView kept
// them in the app store. By whose: what it draws = the window (the layers' colour · the split closed) · how it draws = the kind
// (the factor: auto per bar · by hand · Z · the colour's moving average · its range). Part 2 (rc8's Bar3D inside: the preset
// view · FP lines · the rail · quality) — next.
import type { OptionDef } from '../core/windows/kind';

const T = (key: string) => `baro.opt.bar3d.${key}`;
const v = (key: string, ids: string[]) => ids.map((id) => ({ id, term: `baro.opt.bar3d.${key}.${id}` }));
const num = (key: string, min: number, max: number, step: number, initial: number): OptionDef =>
  ({ key, term: T(key), scope: 'kind', type: 'number', min, max, step, initial, calc: false, onTarget: 'keep', place: { ribbon: true, detail: true } });

export const BAR3D_OPTIONS: OptionDef[] = [
  { key: 'color', term: T('color'), scope: 'window', type: 'pick', toolsOne: true, values: v('color', ['s', 't', 'theta', 'residual', 'grade', 'margin']), initial: 's', calc: false, onTarget: 'keep', place: { tools: 10, ribbon: true, menu: true } },
  { key: 'auto', term: T('auto'), scope: 'kind', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { tools: 20, ribbon: true, detail: true, menu: true } },
  num('factor', 1, 500, 1, 200), // (used when 자동 is off — rc8's ×1 … ×500)
  num('z', 0.1, 20, 0.1, 1),
  num('ma', 5, 201, 2, 31),
  { key: 'range', term: T('range'), scope: 'kind', type: 'pick', values: v('range', ['auto', 'fixed', 'all']), initial: 'auto', calc: false, onTarget: 'keep', place: { detail: true } },
  { key: 'splitClosed', term: T('splitClosed'), scope: 'window', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
];
