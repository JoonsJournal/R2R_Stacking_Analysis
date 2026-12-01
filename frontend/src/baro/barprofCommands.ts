// 층 성분 window's own command (7단계 차례 0 걸음 2-5 — S7_차례0_걸음2_걸음0 §4 · 물음 ③): rc8's own menu of the profile
// (lib/contextMenu openMenu — a point · a span) is not drawn in a 2판 window; its lines come back as the frame's, one set:
// '이 층으로' is the frame's 이 층을 고름 (baro.layer.pick) · '전체 보기' and '고름 풀기' (both let the range go) one line here.
import type { CommandDef } from '../core/commands/types';

export const BARPROF_COMMANDS: CommandDef[] = [
  { id: 'barprof.full', term: 'baro.cmd.barprof.full', scope: 'window', needs: 'view', place: { menu: 'other', search: true, tools: 40 }, icon: 'fit',
    when: (c) => (c.can?.('barprof.full') ? null : 'baro.off.noRange') },
  // (S7-58 · NOTE_1201b §1: rc8's [값 맞춤] — off the body, on the tool row)
  { id: 'barprof.fit', term: 'baro.cmd.barprof.fit', scope: 'window', needs: 'view', place: { menu: 'other', search: true, tools: 41 }, icon: 'zin',
    when: (c) => (c.can?.('barprof.fit') ? null : 'baro.off.noRange') },
];
