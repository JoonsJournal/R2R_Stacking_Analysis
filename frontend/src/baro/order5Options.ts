// 5단계 차례 5 걸음 1 ~ 3 (S5_차례5_걸음0_사슬_진단_경향.md §3 · review S5-10): the options of 품질 사슬 · 롤 경향 · 진단.
// The window's: 품질 사슬's index (rc8's select — 'auto' = the main factor's index, the server chooses) · 롤 경향's view,
// value and lines (rc8's per-screen buttons · checkboxes). The group's: the analysis condition (the FP run chart's
// rtOut · rtPick — one condition for the group, as rc8's one `rtCond` per roll screen).
import type { OptionDef } from '../core/windows/kind';
import { interaction } from '../lib/interaction';
import { RT_COND } from './fprunOptions';

const v = (kind: string, key: string, ids: string[]) => ids.map((id) => ({ id, term: `baro.opt.${kind}.${key}.${id}` }));

/** 걸음 7 (as the FP run chart — rc8's [선택 | 이동 | 확대·축소] row is the frame's tool row): the bar axis' tool, the kind's. */
export const tool = (kind: string): OptionDef => ({ key: 'tool', term: `baro.opt.${kind}.tool`, scope: 'kind', type: 'pick', values: v(kind, 'tool', ['select', 'pan', 'zoom']).map((x, i) => ({ ...x, icon: ['span', 'pan', 'zin'][i] })), initial: 'select', firstFrom: () => interaction().default_tool, calc: false, onTarget: 'keep', place: { tools: 30 } });

export const CHAIN_OPTIONS: OptionDef[] = [
  { key: 'metric', term: 'baro.opt.chain.metric', scope: 'window', type: 'pick', toolsOne: true, values: v('chain', 'metric', ['auto', 'Tilt', 'Bow', 'Zigzag', 'Scale', 'Twist', 'Envelope', 'Overlap', 'BSI']), initial: 'auto', calc: true, onTarget: 'keep', place: { tools: 10, detail: true } },
  tool('chain'),
];

export const TREND_OPTIONS: OptionDef[] = [
  { key: 'view', term: 'baro.opt.trend.view', scope: 'window', type: 'pick', values: v('trend', 'view', ['modes', 'cams']), initial: 'modes', calc: false, onTarget: 'keep', place: { tools: 10, detail: true } },
  { key: 'value', term: 'baro.opt.trend.value', scope: 'window', type: 'pick', values: v('trend', 'value', ['g', 'd', 'both']), initial: 'g', calc: false, onTarget: 'keep', place: { tools: 20, detail: true } },
  { key: 'line', term: 'baro.opt.trend.line', scope: 'window', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  { key: 'cp', term: 'baro.opt.trend.cp', scope: 'window', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  { key: 'err', term: 'baro.opt.trend.err', scope: 'window', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  tool('trend'),
  ...RT_COND,
];

export const DIAG_OPTIONS: OptionDef[] = [...RT_COND,
  // (검토 S8-27c ④: the one page's pressed roll tile — kept with the window by the roll's name, so a window taken down and drawn
  //  again (another tab) shows the same roll; a name not among the rolls → the first, as before)
  { key: 'd1roll', term: 'baro.opt.rolldiag.d1roll', scope: 'window', initial: '', calc: false, onTarget: 'keep', place: {} }];
