// 5단계 차례 4 걸음 1 ~ 3 (S5_차례4_걸음0_풀링_마진.md §2 · review S5-8 §2): the options of 풀링 추세 and 마진·Grade — the
// window's — in its tool row, a new question when changed (Q1 · Q2: rc8 kept them per screen; the margin's index is not the group's index — it is a shape index set
// against the margin, rc8's own select). The values are rc8's selects'.
import type { OptionDef } from '../core/windows/kind';

const v = (kind: string, key: string, ids: string[]) => ids.map((id) => ({ id, term: `baro.opt.${kind}.${key}.${id}` }));

export const POOLED_OPTIONS: OptionDef[] = [
  { key: 'metric', term: 'baro.opt.pooled.metric', scope: 'window', type: 'pick', toolsOne: true, values: v('pooled', 'metric', ['scale_profile', 'tilt', 'bow', 'twist']), initial: 'scale_profile', calc: true, onTarget: 'keep', place: { tools: 10, detail: true, menu: true } },
  { key: 'k', term: 'baro.opt.pooled.k', scope: 'window', type: 'pick', values: v('pooled', 'k', ['5', '10', '15', '20']), initial: '10', calc: true, onTarget: 'keep', place: { tools: 20, detail: true } },
];

export const MARGIN_OPTIONS: OptionDef[] = [
  { key: 'metric', term: 'baro.opt.margin.metric', scope: 'window', type: 'pick', toolsOne: true, values: v('margin', 'metric', ['Tilt', 'Bow', 'Zigzag', 'Scale', 'Twist', 'Envelope', 'Overlap', 'BSI', 'Tilt_MD', 'Tilt_CD']), initial: 'Tilt', calc: true, onTarget: 'keep', place: { tools: 10, detail: true, menu: true } },
];
