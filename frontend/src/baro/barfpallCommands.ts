// FP 모두 window's own commands (검토 S7-58 · NOTE_1201b §1): rc8's chart row inside the body ([전체 보기] · [값 맞춤])
// is not drawn in a 2판 window; its two buttons come back as the window's tool-row commands.
import type { CommandDef } from '../core/commands/types';

export const BARFPALL_COMMANDS: CommandDef[] = [
  { id: 'barfpall.full', term: 'baro.cmd.barprof.full', scope: 'window', needs: 'view', place: { menu: 'other', search: true, tools: 40 }, icon: 'fit',
    when: (c) => (c.can?.('barfpall.full') ? null : 'baro.off.noRange') },
  { id: 'barfpall.fit', term: 'baro.cmd.barprof.fit', scope: 'window', needs: 'view', place: { menu: 'other', search: true, tools: 41 }, icon: 'zin',
    when: (c) => (c.can?.('barfpall.fit') ? null : 'baro.off.noRange') },
];
