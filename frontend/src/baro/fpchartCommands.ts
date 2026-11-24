// ④ FP 차트 window's own commands (5단계 차례 1 걸음 9 — as the first exemplar's, ARCH_05 6.4 · UI_05 3장): the buttons
// of rc8's tool row that are not options — 전체 범위 · 값 맞춤 · 그림 · 표 — and the detail pane's option tab. Its options
// are commands by themselves (core). What needs the drawing has no `run`: the frame asks the chart's handler of its id.
import type { CommandDef } from '../core/commands/types';
import { kindTab } from '../core/windows/optionCommands';

const TAB = kindTab('fpchart');

export const FPCHART_COMMANDS: CommandDef[] = [
  { id: 'fpchart.full', term: 'baro.cmd.fpchart.full', one: 'baro.cmd.fpchart.fullOne', icon: 'fit', scope: 'window', needs: 'view',
    place: { ribbon: { tab: TAB, group: 'baro.cmd.fprun.g.look' }, tools: 60, search: true } },
  { id: 'fpchart.valueFit', term: 'baro.cmd.fprun.valueFit', one: 'baro.cmd.fprun.valueFitOne', icon: 'fity', scope: 'window', needs: 'view',
    place: { ribbon: { tab: TAB, group: 'baro.cmd.fprun.g.look' }, menu: 'other', tools: 70, search: true } },
  { id: 'fpchart.options', term: 'baro.cmd.fprun.options', one: 'baro.cmd.fprun.optionsOne', icon: 'sbr', scope: 'window', needs: 'model',
    place: { tools: 80, search: true }, run: (c) => { c.detail?.('option'); } },
  { id: 'fpchart.png', term: 'baro.cmd.fprun.png', one: 'baro.cmd.fprun.pngOne', icon: 'img', scope: 'window', needs: 'view',
    place: { ribbon: { tab: TAB, group: 'baro.cmd.fprun.g.export' }, menu: 'other', search: true },
    when: (c) => (c.can?.('export.img') ? null : 'baro.off.fpchartData'), run: (c) => { c.view?.('export.img'); } },
  // (rc8's [xlsx] of the FP window — a file the server writes at once: no job)
  { id: 'fpchart.xlsx', term: 'baro.cmd.fprun.xlsx', one: 'baro.cmd.fpchart.xlsxOne', icon: 'xls', scope: 'window', needs: 'view',
    place: { ribbon: { tab: TAB, group: 'baro.cmd.fprun.g.export' }, menu: 'other', search: true },
    when: (c) => (c.can?.('export.xlsx') ? null : 'baro.off.fpchartData'), run: (c) => { c.view?.('export.xlsx'); } },
];
