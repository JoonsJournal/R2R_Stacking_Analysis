// 6단계 걸음 7 — FP 모두's options (S6_걸음0 §2 — the table of overlapping controls): rc8's FpAll kept four in the session
// (fpAll.value · fpAll.layout · fpAll.centre · fpAll.tool2) and read three from the app store (parity · fpMark · fpJoinAll).
// By whose: what it draws = the window (the value kind) · how it draws = the kind (overlay / split · each series centred) ·
// where it looks = the sync group (parity — the FP run chart's very option) · FP charts everywhere = the app (the dots' form ·
// joining all layers — the same options as the FP 연속 차트's). The pointer tool (select · pan · zoom) stays the chart's own
// row's — a passing mode, not kept (as rc8's FP window in a 2판 window keeps its tool in the frame's).
import type { OptionDef } from '../core/windows/kind';
import { FPRUN_OPTIONS } from './fprunOptions';

const T = (key: string) => `baro.opt.fpall.${key}`;
const v = (key: string, ids: string[]) => ids.map((id) => ({ id, term: `baro.opt.fpall.${key}.${id}` }));
const fromFprun = (key: string): OptionDef => { const o = FPRUN_OPTIONS.find((x) => x.key === key); if (!o) throw new Error(`fprun option ${key}`); return o; };

export const FPALL_OPTIONS: OptionDef[] = [
  { key: 'value', term: T('value'), scope: 'window', type: 'pick', toolsOne: true, values: v('value', ['raw', 'actual', 'rel']), initial: 'rel', calc: true, onTarget: 'keep', place: { tools: 10, ribbon: true, menu: true } },
  { key: 'layout', term: T('layout'), scope: 'kind', type: 'pick', toolsOne: true, values: v('layout', ['overlay', 'split']), initial: 'overlay', calc: false, onTarget: 'keep', place: { tools: 30, ribbon: true, menu: true } },
  { key: 'centre', term: T('centre'), scope: 'kind', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { ribbon: true, detail: true, menu: true } },
  fromFprun('parity'), fromFprun('fpMark'), fromFprun('fpJoinAll'),
  // (검토 S7-58 · NOTE_1201b §1: rc8's row inside the body → the tool row — the pointer tool)
  { key: 'tool', term: 'baro.opt.barprof.tool', scope: 'window', type: 'pick', values: ['select', 'pan', 'zoom'].map((id, i) => ({ id, term: `baro.opt.barprof.tool.${id}`, icon: ['span', 'pan', 'zin'][i] })), initial: 'select', calc: false, onTarget: 'keep', place: { tools: 5, menu: true, detail: true } },
];

/** rc8's session keys (FpAll useWinOpt 'bar' · fpAll.*) → this kind's options (the tool stays the chart's own). */
export const FPALL_KEYS: Record<string, string> = { 'fpAll.value': 'value', 'fpAll.layout': 'layout', 'fpAll.centre': 'centre', 'fpAll.tool2': 'tool' }; // (S7-58: the tool is the window's now — its tool row)
