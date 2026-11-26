// 5단계 차례 6 걸음 1 ~ 3 (S5_차례6_걸음0_Datum추세.md · review S5-12 §5): the options of Datum 추세 — the scatter's across
// (a Datum component) and up (an index) are the window's (Q1 — as 마진·Grade's index; rc8's selects, their values), the bar
// axis' tool the kind's (as 품질 사슬 · 롤 경향), the analysis condition the group's (the FP run chart's very two).
import type { OptionDef } from '../core/windows/kind';
import { RT_COND } from './fprunOptions';
import { tool } from './order5Options';

const v = (key: string, ids: string[]) => ids.map((id) => ({ id, term: `baro.opt.datum.${key}.${id}` }));

export const DATUM_OPTIONS: OptionDef[] = [
  { key: 'sx', term: 'baro.opt.datum.sx', scope: 'window', type: 'pick', toolsOne: true, values: v('sx', ['translation_md', 'translation_cd', 'scale_x', 'scale_y', 'rotation', 'shear', 'parity_x', 'parity_y']), initial: 'translation_md', calc: false, onTarget: 'keep', place: { tools: 10, detail: true } },
  { key: 'sy', term: 'baro.opt.datum.sy', scope: 'window', type: 'pick', toolsOne: true, values: v('sy', ['tilt_um_per_layer', 'scale_profile_um', 'final_margin']), initial: 'final_margin', calc: false, onTarget: 'keep', place: { tools: 20, detail: true } },
  tool('datum'),
  ...RT_COND,
];
