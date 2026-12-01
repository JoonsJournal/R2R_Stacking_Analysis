// 설비 타임라인 window's own command (검토 S7-57e §2-1 · NOTE_1201c): rc8's [처음 상태로] sat in the crumbs a window does not
// draw — back as the window's tool-row command (the 전체 보기 place, as the other windows').
import type { CommandDef } from '../core/commands/types';

export const EQTIMELINE_COMMANDS: CommandDef[] = [
  { id: 'eqtimeline.full', term: 'baro.cmd.eqtimeline.full', scope: 'window', needs: 'view', place: { menu: 'other', search: true, tools: 40 }, icon: 'fit' },
];
