// 5단계 차례 3-가 걸음 9 (NOTE_1125 8.5 — U-129): the roll matrix's own commands — at the places of its quick menu (a cell ·
// a row head · the column axis · a region · empty space). What needs the drawing has no `run`: the frame asks the window's
// handler of its id. 전체 보기 everywhere · 기간 풀기 where there is a period (empty space · the axis) · 영역을 놓음 on a region.
// "이것들을 고름" (a region's · a column's bars) is the frame's (core — pick.these).
import type { CommandDef } from '../core/commands/types';
import { kindTab } from '../core/windows/optionCommands';

const TAB = kindTab('rollmatrix');
const ALL = ['cell', 'col', 'region', 'empty']; // (not a row head's — NOTE_1125 8.5)

export const MATRIX_COMMANDS: CommandDef[] = [
  { id: 'matrix.full', term: 'baro.cmd.matrix.full', one: 'baro.cmd.matrix.fullOne', icon: 'fit', scope: 'window', needs: 'view',
    place: { ribbon: { tab: TAB, group: 'baro.cmd.fprun.g.look' }, tools: 60, menu: 'other', at: ALL, placeOnly: true, search: true } },
  { id: 'matrix.periodClear', term: 'baro.cmd.matrix.periodClear', one: 'baro.cmd.matrix.periodClearOne', scope: 'window', needs: 'view',
    place: { menu: 'other', at: ['empty', 'col'], placeOnly: true, search: true }, when: (c) => (c.can?.('matrix.periodClear') ? null : 'baro.off.noPeriod') },
  // 3-나 걸음 4: a band head's (place 'band') — fold · open (its rolls: the frame's 이것들을 고름)
  { id: 'matrix.bandFold', term: 'baro.cmd.matrix.bandFold', scope: 'window', needs: 'view', place: { menu: 'other', at: ['band'], placeOnly: true } },
  { id: 'matrix.regionClear', term: 'baro.cmd.matrix.regionClear', scope: 'window', needs: 'view', place: { menu: 'pick', at: ['region'], placeOnly: true } },
];
