// 7단계 차례 0 걸음 2-3 (S7_차례0_걸음2_걸음0 §2 · review S7-2 §2 ①): the 넘기기 lines that carry what is picked to another
// analysis by changing the pick — down ('Bar 분석 — 이 롤의 bar n 개로': a roll's bars become the pick; the Bar windows take
// bars only — U-142) and back up ('롤 분석 — 이 bar 의 롤로': the bars' rolls become the pick). One command each, in the
// ribbon's 넘기기 group, a quick menu's 넘기기 ▸, and (걸음 2-4) the button of a Bar window that meets a roll. Named by where
// they go, no arrows (review S7-2 §3 4).
import type { CmdCtx, Command, Off } from '../core/commands/types';
import type { TreeView } from '../core/targets/tree';
import { sameRef, type TargetRef } from '../core/targets/types';
import { t } from '../core/terms';
import { levelOf, oldRowOff } from './levels';

/** A Bar window pages a hundred bars at most (the kinds' `pageMax`). */
export const BARS_MAX = 100;
export type PassTree = Pick<TreeView, 'parent' | 'children'>;
type Part = Pick<Command, 'when' | 'run' | 'label' | 'hide'>;
/** What a line reads as picked: the set, or the row pressed outside it (as the frame's open lines). */
export const pickedOf = (c: CmdCtx): TargetRef[] => (c.hit && !c.members.some((m) => sameRef(m, c.hit!)) ? [c.hit] : c.members);
const uniq = (refs: TargetRef[]): TargetRef[] => refs.filter((r, i) => refs.findIndex((x) => sameRef(x, r)) === i);
/** A window of that unit is there already (the pick changed — it follows); else the first one is opened. */
const ensure = (c: CmdCtx, unitOf: (kind: string) => string | undefined, unit: string, kind: string) => { if (!(c.kinds?.() ?? []).some((k) => unitOf(k) === unit)) c.open?.(kind); };

/** Down: one roll → its bars (1 ~ 100). Bars picked already: on (it opens the first Bar window when none is there). */
export function goBars(tree: PassTree, unitOf: (kind: string) => string | undefined): Part {
  const at = (c: CmdCtx) => { const refs = pickedOf(c), p = levelOf(refs, tree);
    const roll = !p.empty && !p.mixed && p.level === 'R1' ? refs.find((r) => r.kind === 'roll') ?? null : null;
    return { p, roll, bars: roll ? tree.children(roll, {}) : undefined }; };
  const off = (c: CmdCtx): Off | null => { const { p, roll, bars } = at(c);
    if (!p.empty && !p.raised && p.level === 'B') return null;
    if (!roll) return 'baro.pass.bars.pickOne';
    if (!bars) return 'core.state.loading';
    return bars.length === 0 ? 'baro.pass.bars.none' : bars.length > BARS_MAX ? { term: 'baro.pass.bars.max', slots: { max: BARS_MAX, n: bars.length } } : null; };
  return {
    when: off,
    hide: (c) => !at(c).roll, // (a quick menu: only where it goes down — bars picked already: the Bar windows' own open lines)
    label: (c) => { const { roll, bars } = at(c); return roll && bars?.length ? t('baro.pass.bars', { n: bars.length }) : t('baro.c.go.bar'); },
    run: (c) => { if (off(c)) return; const { roll, bars } = at(c);
      if (roll && bars) { c.reveal?.(roll); c.pickAll?.(bars); c.say?.(t('baro.pass.bars.said', { n: bars.length })); } // (the roll's row opened: the new pick shows in the explorer)
      ensure(c, unitOf, 'baro-unit-bar', 'bar3d'); },
  };
}

/** Back up: bars → their rolls (the roll they came from, when they are one roll's). At a roll level already: on (the
 *  first roll window when none is there); above it: off by the level table, as before. */
export function goRoll(tree: PassTree, unitOf: (kind: string) => string | undefined): Part {
  const bars = (c: CmdCtx) => { const refs = pickedOf(c), p = levelOf(refs, tree); return !p.empty && !p.raised && p.level === 'B' ? refs.filter((r) => r.kind === 'bar') : null; };
  const off = (c: CmdCtx): Off | null => (bars(c) ? null : oldRowOff({ of: 'roll', pass: true }, levelOf(pickedOf(c), tree)));
  return {
    when: off,
    hide: (c) => !bars(c), // (a quick menu: only where it goes back up)
    label: (c) => (bars(c) ? t('baro.pass.roll') : t('baro.c.go.roll')),
    run: (c) => { if (off(c)) return; const bs = bars(c);
      if (bs) { const rolls = uniq(bs.map((b) => tree.parent(b)).filter((r): r is TargetRef => !!r)); if (!rolls.length) return; c.pickAll?.(rolls); c.say?.(t('baro.pass.roll.said', { n: rolls.length })); }
      ensure(c, unitOf, 'baro-unit-roll', 'fprun'); },
  };
}
