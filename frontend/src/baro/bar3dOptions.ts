// 6단계 걸음 7 — 3D 보기's options, part 1 (S6_걸음0 §2): what the window body hands rc8's Bar3D (props) — rc8's BarView kept
// them in the app store. By whose: what it draws = the window (the layers' colour · the split closed) · how it draws = the kind
// (the factor: auto per bar · by hand · Z · the colour's moving average · its range). Part 2 (rc8's Bar3D inside: the preset
// view · FP lines · the rail · quality) — next.
import type { OptionDef } from '../core/windows/kind';
import { FPRUN_OPTIONS } from './fprunOptions';

const fromFprun = (key: string): OptionDef => { const o = FPRUN_OPTIONS.find((x) => x.key === key); if (!o) throw new Error(`fprun option ${key}`); return o; };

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
  // part 2 — rc8's Bar3D inside (through the window's host) · the parity the group's (the FP run chart's very option)
  { key: 'preset', term: T('preset'), scope: 'kind', type: 'pick', toolsOne: true, values: v('preset', ['iso', 'front', 'side', 'top']), initial: 'iso', calc: false, onTarget: 'keep', place: { tools: 30, ribbon: true, menu: true } },
  { ...fromFprun('parity'), toolsOne: true }, // (NOTE_1201b: one button + its list — room for 성분 on the tool row)
  // 검토 S7-56b §1-1 (FEEDBACK_1201 B10 · B12 — rc8 에 있던 것): the component view (rc8's CompPicker — the 3D drawn from the layer
  // components only · their trend or jitter) and the layer view (rc8's LayerControl — 전체 표시 + 강조 · 단면 · 범위). The window's.
  { key: 'comp', term: T('comp'), scope: 'window', type: 'list', initial: null, calc: false, onTarget: 'keep', place: { detail: true, menu: true },
    choices: ['translation', 'scale', 'rotation', 'shear', 'residual'].map((id) => ({ id, term: `baro.opt.bar3d.comp.${id}` })) },
  { key: 'part', term: T('part'), scope: 'window', type: 'pick', toolsOne: true, values: v('part', ['both', 'trend', 'jitter']), initial: 'both', calc: false, onTarget: 'keep', place: { tools: 33, detail: true, menu: true } }, // (NOTE_1201b §3: 도구 줄 '성분' — the components themselves in 옵션 › 성분 · a list is not a tool-row button)
  { key: 'section', term: T('section'), scope: 'window', type: 'pick', toolsOne: true, values: v('section', ['full', 'section', 'range']), initial: 'full', calc: false, onTarget: 'keep', place: { tools: 35, detail: true, menu: true } },
  { key: 'ghost', term: T('ghost'), scope: 'kind', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { ribbon: true, detail: true, menu: true } },
  { key: 'perspective', term: T('perspective'), scope: 'kind', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { detail: true } },
  { key: 'fpMode', term: T('fpMode'), scope: 'kind', type: 'pick', values: v('fpMode', ['front', 'all', 'none']), initial: 'front', calc: false, onTarget: 'keep', place: { ribbon: true, detail: true, menu: true } },
  // (rc5 #6 · S9f 4 · rc8 CamPanel: the camera lines shown — a check box per corner · side (null = all; rc8's fpOff = the ones not) ·
  //  검토 S7-85 ①: with 그리기 · 가려진 것 점선 under one name — the kind's, as rc8's fpOff (barStore k3d))
  { key: 'camOn', term: T('camOn'), scope: 'kind', type: 'list', initial: null, calc: false, onTarget: 'keep', place: { menu: true, detail: true },
    choices: ['TL', 'TR', 'ML', 'MR', 'BL', 'BR'].map((id) => ({ id, term: `baro.opt.bar3d.camOn.${id}` })) },
  { key: 'hiddenDash', term: T('hiddenDash'), scope: 'kind', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { detail: true } },
  { key: 'gfx', term: T('gfx'), scope: 'app', type: 'pick', values: v('gfx', ['auto', 'hq', 'lite']), initial: 'auto', calc: false, onTarget: 'keep', place: { detail: true } },
  { key: 'axesMode', term: T('axesMode'), scope: 'app', type: 'pick', values: v('axesMode', ['auto', 'always', 'off']), initial: 'auto', calc: false, onTarget: 'keep', place: { detail: true } },
  // (rc5 #6 · S9f 3 · rc8 BarView: the play speed — layers a second · rc8's four)
  { key: 'speed', term: T('speed'), scope: 'kind', type: 'pick', initial: 's120', calc: false, onTarget: 'keep', place: { menu: true, detail: true },
    values: ['s30', 's60', 's120', 's300'].map((id) => ({ id, term: `baro.opt.bar3d.speed.${id}` })) },
  { key: 'splitClosed', term: T('splitClosed'), scope: 'window', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
];
