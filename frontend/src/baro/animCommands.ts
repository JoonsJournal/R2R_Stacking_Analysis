// 5단계 차례 7 · 애니메이션 걸음 3: rc8's keys of the animation (3.1 · 5 — Space ▶/⏸ · ← → a layer · Ctrl + ← → a bar ·
// Home · End · ↑ ↓ a speed step) as the window's commands — the frame's one place for keys runs them (ARCH_05 6.7), not a
// listener of the page. Each asks the window in use to do it (its handler — the name is the id); off unless that window
// is an animation (in another window the key does nothing — its own meaning, if any, stays).
import type { CmdCtx, CommandDef } from '../core/commands';

const notHere = (c: CmdCtx) => (c.kind === 'rollanim' ? null : 'baro.anim.notHere');
const k = (id: string, key: string, menu?: 'other'): CommandDef =>
  ({ id: `anim.${id}`, term: `baro.cmd.anim.${id}`, scope: 'window', needs: 'view', of: 'rollanim', when: notHere, place: { key, ...(menu ? { menu } : {}) } });

export const ANIM_COMMANDS: CommandDef[] = [
  k('play', 'Space', 'other'), k('prev', 'ArrowLeft'), k('next', 'ArrowRight'), k('prevBar', 'Ctrl+ArrowLeft'), k('nextBar', 'Ctrl+ArrowRight'),
  k('first', 'Home', 'other'), k('last', 'End', 'other'), k('faster', 'ArrowUp'), k('slower', 'ArrowDown'),
];

/** What the window's [?] lists beside the frame's map. */
export const ANIM_MAP: { keys: string; does: string }[] = [
  { keys: 'Ctrl+휠', does: 'baro.anim.map.zoom' }, { keys: 'Shift+끌기', does: 'baro.anim.map.pan' }, { keys: 'Shift+휠', does: 'baro.anim.map.factor' },
];
