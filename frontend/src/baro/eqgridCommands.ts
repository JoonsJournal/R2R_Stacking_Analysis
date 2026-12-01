// 현상 지도 B · 설비 비교 window's own command (검토 S7-57e §2-1 · NOTE_1201c): rc8's grid [맞춤] (the whole grid in the box)
// — the tool row's, as the other windows' 전체 보기.
import type { CommandDef } from '../core/commands/types';

/** One per kind (a command id is the app's once — the two grid kinds share the body). */
export const eqgridCommands = (kind: string): CommandDef[] => [
  { id: `${kind}.fit`, term: 'baro.cmd.eqgrid.fit', scope: 'window', needs: 'view', place: { menu: 'other', search: true, tools: 40 }, icon: 'fit' },
];
