// 5단계 차례 7 · 애니메이션 걸음 1 (S5_차례7_걸음0 §1 · rc4): its options by whose — what it plays is the window's (the
// value · the step unit · NG bars), how it plays and draws the kind's (speeds · repeat · afterimages · trail · arrows ·
// the deviation factor), the parity the group's (the FP run chart's very one). The span to play is the group's selection,
// not an option (START_S5: "애니메이션의 구간 = 묶음의 고름"). rc8's session keys anim.* map one to one (animBody — next step).
import type { OptionDef } from '../core/windows/kind';
import { FPRUN_OPTIONS } from './fprunOptions';

const v = (key: string, ids: string[]) => ids.map((id) => ({ id, term: `baro.opt.anim.${key}.${id}` }));
const T = (key: string) => `baro.opt.anim.${key}`;
const flag = (key: string, initial: boolean, place: OptionDef['place'] = { detail: true }): OptionDef =>
  ({ key, term: T(key), scope: 'kind', type: 'flag', initial, calc: false, onTarget: 'keep', place });
const num = (key: string, min: number, max: number, step: number, initial: number): OptionDef =>
  ({ key, term: T(key), scope: 'kind', type: 'number', min, max, step, initial, calc: false, onTarget: 'keep', place: { detail: true } });

export const ANIM_OPTIONS: OptionDef[] = [
  // the window's (what it plays)
  { key: 'value', term: T('value'), scope: 'window', type: 'pick', toolsOne: true, values: v('value', ['raw', 'actual', 'rel']), initial: 'actual', calc: true, onTarget: 'keep', place: { tools: 10, ribbon: true, menu: true } },
  { key: 'unit', term: T('unit'), scope: 'window', type: 'pick', values: v('unit', ['layer', 'bar']), initial: 'layer', calc: false, onTarget: 'keep', place: { tools: 20, ribbon: true } },
  { key: 'ng', term: T('ng'), scope: 'window', type: 'flag', initial: true, calc: true, onTarget: 'keep', place: { ribbon: true, detail: true, menu: true } },
  // the kind's (how it plays · draws)
  num('speedLayer', 0, 5000, 1, 0), // (0 = 자동: 60 층/초, 2000 층 넘으면 240 — rc8's)
  num('speedBar', 1, 30, 1, 3),
  flag('loop', false, { detail: true, menu: true }),
  num('nStart', 0, 10, 1, 5),
  num('nSame', 0, 10, 1, 3),
  num('trailSec', 0, 5, 0.5, 1), // (rc8: interaction().anim_trail_sec — the body passes the app's value when unset)
  flag('join', true),
  { key: 'arrows', term: T('arrows'), scope: 'kind', type: 'pick', values: v('arrows', ['split', 'one', 'off']), initial: 'split', calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  flag('smooth', true),
  flag('square', false),
  flag('modes', true),
  flag('diag', true, { detail: true, menu: true }),
  flag('factorAuto', true, { detail: true, menu: true }),
  // U-200 (검토 S7-158a): '돌려 보기' — a camera's moves turned back by the FP chart's rule (lib/turnView) · shown only
  { key: 'turn', term: T('turn'), scope: 'window', type: 'pick', toolsOne: true, values: v('turn', ['off', 'r90', 'r180', 'r270']), initial: 'off', calc: false, onTarget: 'keep', place: { tools: 30, detail: true, menu: true } },
  { key: 'turnCam', term: T('turnCam'), scope: 'window', type: 'pick', values: v('turnCam', ['FP1', 'FP2', 'FP3', 'FP4']), initial: 'FP3', calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  num('factor', 1, 5000, 1, 200),
  // the group's — the FP run chart's very one
  ...FPRUN_OPTIONS.filter((o) => o.key === 'parity'),
];

/** rc8's session keys (AnimWindow useSessionState 'roll' · anim.*) → this kind's options. */
export const ANIM_KEYS: Record<string, string> = { 'anim.kind': 'value', 'anim.unit': 'unit', 'anim.ng': 'ng', 'anim.speed': 'speedLayer',
  'anim.speedBar': 'speedBar', 'anim.loop': 'loop', 'anim.nStart': 'nStart', 'anim.nSame': 'nSame', 'anim.trailSec': 'trailSec',
  'anim.join': 'join', 'anim.arrows': 'arrows', 'anim.smooth': 'smooth', 'anim.square': 'square', 'anim.modes': 'modes',
  'anim.diag': 'diag', 'anim.autoF': 'factorAuto', 'anim.factor': 'factor', 'anim.turn': 'turn', 'anim.turnCam': 'turnCam' };
