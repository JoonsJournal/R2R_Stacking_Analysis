// 5단계 차례 4 걸음 4 (S5_차례4_걸음0_풀링_마진.md · review S5-8 Q3): 마진·Grade's own command — the rolls' what-if, asked when
// pressed (rc8's [계산] — a few seconds: the frame's job list says it) · off with its reason unless 1 ~ 4 rolls are picked.
import type { CommandDef } from '../core/commands/types';
import { kindTab } from '../core/windows/optionCommands';

export const MARGIN_COMMANDS: CommandDef[] = [
  { id: 'margin.whatif', term: 'baro.cmd.margin.whatif', one: 'baro.cmd.margin.whatifOne', icon: 'play', scope: 'window', needs: 'view',
    place: { ribbon: { tab: kindTab('rollmargin'), group: 'baro.cmd.fprun.g.look' }, tools: 30, menu: 'other', search: true },
    when: (c) => (c.can?.('margin.whatif') ? null : 'baro.off.whatif') },
];
