// 5단계 차례 6 걸음 1 ~ 3 (S5_차례6_걸음0_Datum추세.md · review S5-12 §5): Datum 추세's commands — 전체 범위 · 값 맞춤 (as
// 품질 사슬 · 롤 경향), 발자국 재생 (Q3 — pressed: it plays, pressed again: it stops; rc8's [▶ 재생]) and "FP 연속 차트에서
// 보기" (Q4 — the group's current bar to the bar looked at; the FP run chart follows it, opened when not there). The part
// answers them (its `handle`): off with their reason while it cannot.
import type { CommandDef } from '../core/commands/types';
import { kindTab } from '../core/windows/optionCommands';
import { two } from './order5Commands';

export const DATUM_COMMANDS: CommandDef[] = [
  ...two('rolldatum', 'datum'),
  // (Q2: the move map's × — the head's; no place of its own)
  { id: 'datum.pairClear', term: 'baro.datum.pairClear', scope: 'window', needs: 'view', when: (c) => (c.can?.('datum.pairClear') ? null : 'baro.off.datum.pair') },
  { id: 'datum.play', term: 'baro.cmd.datum.play', one: 'baro.cmd.datum.playOne', icon: 'play', scope: 'window', needs: 'view',
    place: { ribbon: { tab: kindTab('rolldatum'), group: 'baro.cmd.fprun.g.look' }, tools: 40, search: true },
    when: (c) => (c.can?.('datum.play') ? null : 'baro.off.datum.play') },
  { id: 'datum.toFp', term: 'baro.cmd.datum.toFp', one: 'baro.cmd.datum.toFpOne', icon: 'a-fprun', scope: 'window', needs: 'view',
    place: { ribbon: { tab: kindTab('rolldatum'), group: 'baro.cmd.fprun.g.look' }, tools: 50, menu: 'other', search: true },
    when: (c) => (c.can?.('datum.toFp') ? null : 'baro.off.datum.toFp') },
];
