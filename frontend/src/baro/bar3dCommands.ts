// 3D 보기 window's own command (검토 S7-14 §2 — U-151 '빠짐 0'): rc8's Bar screen started the 3D's layer play with its ▶ — the
// 2판 window had nothing to start it. '층 재생' on the tool row and in the window's menu: from the layer in use, layer by layer
// at the 3D's speed (its playSpeed); pressed again — stopped. The play head goes to the group's pointer (the other windows
// follow it, as rc8's profiles followed the play head). The window does it (baro/bar3dBody).
import type { CommandDef } from '../core/commands/types';
import { kindTab } from '../core/windows/optionCommands';

/** 검토 S7-85 §2 (대조 hint-3d · rc8 BarView's '3D: 끌기 = 회전 · 휠 = 확대 · 오른쪽 끌기 = 이동'): where the 3D does otherwise than
 *  the frame's map — the window's [?]. Q · E: the 90° turns (bar3dBody's keys). */
export const BAR3D_MAP: { keys: string; does: string }[] = [
  { keys: 'core.map.k.drag', does: 'baro.b3.map.drag' }, { keys: 'core.map.k.wheel', does: 'baro.b3.map.wheel' }, { keys: '오른쪽 끌기', does: 'baro.b3.map.pan' }, { keys: 'Q · E', does: 'baro.b3.map.turn' },
];

export const BAR3D_COMMANDS: CommandDef[] = [
  { id: 'bar3d.play', term: 'baro.cmd.bar3d.play', one: 'baro.cmd.bar3d.playOne', icon: 'play', scope: 'window', needs: 'view',
    place: { ribbon: { tab: kindTab('bar3d'), group: 'baro.cmd.fprun.g.look' }, tools: 45, menu: 'other', search: true },
    // (no pressed look — the frame's tool row is not drawn again on the old store's play: as 데이텀's ▶; the tip says 다시 누르면 멈춤)
    when: (c) => (c.can?.('bar3d.play') ? null : 'baro.off.bar3d.play') },
  // (rc5 #6 · S9f 3 · rc8's ■: stops the play and lets the head go — on while a head is there)
  { id: 'bar3d.stop', term: 'baro.cmd.bar3d.stop', one: 'baro.cmd.bar3d.stopOne', scope: 'window', needs: 'view', // (no icon of its own — the words '멈춤 ■')
    place: { ribbon: { tab: kindTab('bar3d'), group: 'baro.cmd.fprun.g.look' }, menu: 'other', search: true }, // (not on the tool row — ten at most · R2)
    when: (c) => (c.can?.('bar3d.stop') ? null : 'baro.off.bar3d.stop') },
  // 검토 S7-56b §1-1 (FEEDBACK_1201 B11 — rc8 의 ⟲ ⟳): a 90° turn about the layer axis — the keys Q · E did it alone (no button)
  ...(['l', 'r'] as const).map((d): CommandDef => ({ id: `bar3d.rot${d}`, term: `baro.cmd.bar3d.rot${d}`, one: `baro.cmd.bar3d.rot${d}One`, icon: d === 'l' ? 'rotl' : 'rotr', scope: 'window', needs: 'view',
    place: { ribbon: { tab: kindTab('bar3d'), group: 'baro.cmd.fprun.g.look' }, tools: d === 'l' ? 31 : 32, menu: 'other', search: true },
    when: (c) => (c.can?.(`bar3d.rot${d}`) ? null : 'baro.off.bar3d.play') })),
  // (RC8 부품 대조 46: rc8's [맞춤] — the 3D's camera back on the stack's box)
  { id: 'bar3d.fit', term: 'baro.cmd.bar3d.fit', one: 'baro.cmd.bar3d.fitOne', icon: 'fit', scope: 'window', needs: 'view',
    place: { tools: 33, menu: 'other', search: true }, when: (c) => (c.can?.('bar3d.fit') ? null : 'baro.off.bar3d.play') },
];
