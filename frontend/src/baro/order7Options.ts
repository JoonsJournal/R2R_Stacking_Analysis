// 5단계 차례 7 걸음 1 ~ 3 of 층 히트맵 (S5_차례7_걸음0 §1 · rc4): its options by whose — rc8's address keys (hm_*) become
// the window's (what it draws: the value · the view · the transform · the rows' axis · the colour and its sub-value), the
// colour fit · the play speed · the pause marks the kind's (how it draws), the parity the group's (the FP run chart's very
// one — the same key in the group's view), the bar axis' tool the kind's (as the other roll windows). rc8's colour range
// (fixed · auto) and calculation reference stay the app's settings (the old frame's store) — not options here.
import type { OptionDef } from '../core/windows/kind';
import { FPRUN_OPTIONS } from './fprunOptions';
import { tool } from './order5Options';

const v = (key: string, ids: string[]) => ids.map((id) => ({ id, term: `baro.opt.heat.${key}.${id}` }));
const T = (key: string) => `baro.opt.heat.${key}`;

/** The layer values the server answers (app/matrix.py LAYER_PARAMS) — 'grade' · 'margin_min' for DB bars only. */
export const HEAT_PARAMS = ['tx', 'ty', 't', 's', 'rot', 'residual', 'grade', 'margin_min'];

export const HEAT_OPTIONS: OptionDef[] = [
  // the window's (rc8's hm_* — what it draws)
  { key: 'param', term: T('param'), scope: 'window', type: 'pick', toolsOne: true, values: v('param', HEAT_PARAMS), initial: 'tx', calc: true, onTarget: 'keep', place: { tools: 10, ribbon: true, menu: true } },
  { key: 'view', term: T('view'), scope: 'window', type: 'pick', toolsOne: true, values: v('view', ['join', 'side', 'single', 'diff']), initial: 'join', calc: false, onTarget: 'keep', place: { tools: 15, ribbon: true } },
  { key: 'tx', term: T('tx'), scope: 'window', type: 'pick', values: v('tx', ['raw', 'bardiff', 'shape', 'rest']), initial: 'raw', calc: true, onTarget: 'keep', place: { ribbon: true, detail: true } },
  { key: 'yAxis', term: T('yAxis'), scope: 'window', type: 'pick', values: v('yAxis', ['layer', 'time']), initial: 'layer', calc: false, onTarget: 'keep', place: { ribbon: true, detail: true, menu: true } },
  { key: 'colour', term: T('colour'), scope: 'window', type: 'pick', values: v('colour', ['now', 'mode', 'cam']), initial: 'now', calc: true, onTarget: 'keep', place: { ribbon: true, detail: true } },
  { key: 'range', term: T('range'), scope: 'window', type: 'pick', values: v('range', ['auto', 'fixed']), initial: 'auto', calc: false, onTarget: 'keep', place: { detail: true, menu: true } }, // (S5-31 §3 ②: rc8's 색 범위 — the app's in the old frame)
  { key: 'sub', term: T('sub'), scope: 'window', type: 'pick', values: v('sub', ['Tx', 'Ty', 'Sx', 'Sy', 'rot', 'shear', 'Kx', 'Ky']), initial: 'Tx', calc: true, onTarget: 'keep', place: { detail: true } },
  // the kind's (how it draws)
  { key: 'fitVis', term: T('fitVis'), scope: 'kind', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  { key: 'speed', term: T('speed'), scope: 'kind', type: 'pick', values: v('speed', ['0.5', '1', '2', '4']), initial: '1', calc: false, onTarget: 'keep', place: { detail: true } },
  { key: 'pauses', term: T('pauses'), scope: 'kind', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { detail: true, menu: true } }, // (U-130 — the layer axis' marks, as the FP run chart's)
  tool('heat'),
  // the group's — the FP run chart's very one (the same key in the group's view)
  ...FPRUN_OPTIONS.filter((o) => o.key === 'parity'),
];
