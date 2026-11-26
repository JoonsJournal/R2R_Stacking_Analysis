// 5단계 차례 5 걸음 7 (as the FP run chart's 전체 범위 · 값 맞춤 — fprunCommands): 품질 사슬 · 롤 경향's two commands that need
// their drawing — the part answers them (its `handle`); rc8's own buttons are not drawn in a 2판 window.
import type { CommandDef } from '../core/commands/types';
import { kindTab } from '../core/windows/optionCommands';

export const two = (kind: string, id: string): CommandDef[] => [
  { id: `${id}.full`, term: 'baro.cmd.fprun.full', one: 'baro.cmd.fprun.fullOne', icon: 'fit', scope: 'window', needs: 'view',
    place: { ribbon: { tab: kindTab(kind), group: 'baro.cmd.fprun.g.look' }, tools: 60, search: true } },
  { id: `${id}.valueFit`, term: 'baro.cmd.fprun.valueFit', one: 'baro.cmd.fprun.valueFitOne', icon: 'fity', scope: 'window', needs: 'view',
    place: { ribbon: { tab: kindTab(kind), group: 'baro.cmd.fprun.g.look' }, menu: 'other', tools: 70, search: true } },
];
export const CHAIN_COMMANDS = two('rollchain', 'chain');
export const TREND_COMMANDS = two('rolltrend', 'trend');
