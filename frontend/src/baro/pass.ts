// 7단계 차례 0 걸음 2-3 (S7_차례0_걸음2_걸음0 §2 · review S7-2 §2 ①): the 넘기기 lines that carry what is picked to another
// analysis by changing the pick — down ('Bar 분석 — 이 롤의 bar n 개로': a roll's bars become the pick; the Bar windows take
// bars only — U-142) and back up ('롤 분석 — 이 bar 의 롤로': the bars' rolls become the pick). One command each, in the
// ribbon's 넘기기 group, a quick menu's 넘기기 ▸, and (걸음 2-4) the button of a Bar window that meets a roll. Named by where
// they go, no arrows (review S7-2 §3 4).
import type { CmdCtx, Command, Off } from '../core/commands/types';
import { pickedLevel } from './pickedLevel';
import type { TreeView } from '../core/targets/tree';
import { sameRef, type TargetRef } from '../core/targets/types';
import { t } from '../core/terms';
import { oldRowOff } from './levels';

/** A Bar window pages a hundred bars at most (the kinds' `pageMax`). */
export const BARS_MAX = 100;
/** `describe`: a roll's own numbers (the explorer's — its NG bars; none known: not said). */
/** `loadOf`: asks the tree to read a row's children when it never has (the explorer's own way — BaroTree.loadOf). */
export type PassTree = Pick<TreeView, 'parent' | 'children'> & { describe?(ref: TargetRef): { count?: number; ng?: number }; loadOf?(ref: TargetRef): unknown; subscribe?(fn: () => void): () => void };
type Part = Pick<Command, 'when' | 'run' | 'label' | 'hide'>;
/** What a line reads as picked: the set, or the row pressed outside it (as the frame's open lines). */
export const pickedOf = (c: CmdCtx): TargetRef[] => (c.hit && !c.members.some((m) => sameRef(m, c.hit!)) ? [c.hit] : c.members);
const same = (a: TargetRef[], b: TargetRef[]): boolean => a.length === b.length && a.every((x, i) => sameRef(x, b[i]));
const uniq = (refs: TargetRef[]): TargetRef[] => refs.filter((r, i) => refs.findIndex((x) => sameRef(x, r)) === i);
/** A window of that unit is there already (the pick changed — it follows); else the first one is opened. */
const ensure = (c: CmdCtx, unitOf: (kind: string) => string | undefined, unit: string, kind: string) => { if (!(c.kinds?.() ?? []).some((k) => unitOf(k) === unit)) c.open?.(kind); };

/** Down: one roll → its bars (1 ~ 100). Bars picked already: on (it opens the first Bar window when none is there).
 *  How many: the roll's bars when they are read, else the roll's own numbers (the explorer's — bars + NG): the line does not
 *  wait for a read (found by the checks: the ribbon is not drawn again when the tree has read — it stayed '불러오는 중').
 *  Pressed before they are read: the roll's row is opened, they are asked for, and picked when they come. */
export function goBars(tree: PassTree, unitOf: (kind: string) => string | undefined): Part {
  const at = (c: CmdCtx) => { const refs = pickedOf(c), p = pickedLevel(refs, tree, c);
    const roll = !p.empty && !p.mixed && p.level === 'R1' ? refs.find((r) => r.kind === 'roll') ?? null : null;
    const bars = roll ? tree.children(roll, {}) : undefined, d = roll ? tree.describe?.(roll) : undefined;
    const n = bars ? bars.length : d?.count != null ? d.count + (d.ng ?? 0) : null;
    return { p, roll, bars, n, ng: d?.ng ?? 0 }; };
  const off = (c: CmdCtx): Off | null => { const { p, roll, n } = at(c);
    if (!p.empty && !p.raised && p.level === 'B') return null;
    if (!roll) return 'baro.pass.bars.pickOne';
    // (no number known at all: asked for. Asking whether it is on does a thing here — the tree reads a roll once: BaroTree.loadOf
    //  asks only when it never has, so being drawn again and again does not ask again — review S7-7 §1 2)
    if (n == null) { tree.loadOf?.(roll); return 'core.state.loading'; }
    return n === 0 ? 'baro.pass.bars.none' : n > BARS_MAX ? { term: 'baro.pass.bars.max', slots: { max: BARS_MAX, n } } : null; };
  const go = (c: CmdCtx, bars: TargetRef[]) => { c.pickAll?.(bars); c.say?.(t('baro.pass.bars.said', { n: bars.length })); ensure(c, unitOf, 'baro-unit-bar', 'bar3d'); };
  return {
    when: off,
    hide: (c) => !at(c).roll, // (a quick menu: only where it goes down — bars picked already: the Bar windows' own open lines)
    // (review S7-4 물음 ①: every row under the roll is picked — the NG bars too; the roll's row says its bars without them
    //  ('bar 42' beside 45 picked), so the line says how many of them are NG)
    label: (c) => { const { roll, n, ng } = at(c); return roll && n ? t(ng > 0 ? 'baro.pass.bars.ng' : 'baro.pass.bars', { n, ng }) : t('baro.c.go.bar'); },
    run: (c) => { if (off(c)) return; const { roll, bars } = at(c);
      if (!roll) { ensure(c, unitOf, 'baro-unit-bar', 'bar3d'); return; } // (bars picked already)
      c.reveal?.(roll); // (the roll's row opened: the new pick shows in the explorer)
      if (bars) { go(c, bars); return; }
      tree.loadOf?.(roll);
      // (review S7-7 §1 1: the bars come later — if the pick was changed meanwhile, what came late is dropped: it never
      //  overwrites a newer pick. As a big computation whose target was changed — S-7.)
      const was = c.members;
      const stop = tree.subscribe?.(() => { const b = tree.children(roll, {}); if (!b) return; stop?.();
        const now = c.picked?.() ?? was;
        if (same(now, was) && b.length && b.length <= BARS_MAX) go(c, b); }); },
  };
}

/** Back up: bars → their rolls (the roll they came from, when they are one roll's). At a roll level already: on (the
 *  first roll window when none is there); above it: off by the level table, as before. */
export function goRoll(tree: PassTree, unitOf: (kind: string) => string | undefined): Part {
  const bars = (c: CmdCtx) => { const refs = pickedOf(c), p = pickedLevel(refs, tree, c); return !p.empty && !p.raised && p.level === 'B' ? refs.filter((r) => r.kind === 'bar') : null; };
  const off = (c: CmdCtx): Off | null => (bars(c) ? null : oldRowOff({ of: 'roll', pass: true }, pickedLevel(pickedOf(c), tree, c)));
  return {
    when: off,
    hide: (c) => !bars(c), // (a quick menu: only where it goes back up)
    label: (c) => (bars(c) ? t('baro.pass.roll') : t('baro.c.go.roll')),
    run: (c) => { if (off(c)) return; const bs = bars(c);
      if (bs) { const rolls = uniq(bs.map((b) => tree.parent(b)).filter((r): r is TargetRef => !!r)); if (!rolls.length) return; c.pickAll?.(rolls); c.say?.(t('baro.pass.roll.said', { n: rolls.length })); }
      ensure(c, unitOf, 'baro-unit-roll', 'fprun'); },
  };
}

/** 7단계 차례 7 걸음 1 (S7_차례7_걸음0_얹기_넘기기 §2 · 검토 S7-47): 넘기기 to the 2판 windows that are on — 원인 분석 (`causean`)
 *  and 설비 요약 (`eqsummary`) — where they went to the old frame. 원인 분석: rolls · a model as they are (the window takes
 *  them); bars: their rolls become the pick first (one step up, as goRoll). 설비 요약: the pick stays (U-153 · §5a rule 3 —
 *  only going down changes it; the summary reads up from a roll · a model). Off where the level table says. */
export function goWindow(tree: PassTree, unitOf: (kind: string) => string | undefined, to: 'cause' | 'eq'): Part {
  const kind = to === 'cause' ? 'causean' : 'eqsummary';
  const level = { of: to, pass: true } as const;
  const at = (c: CmdCtx) => { const refs = pickedOf(c), p = pickedLevel(refs, tree, c); return { refs, p }; };
  const off = (c: CmdCtx): Off | null => { const { refs, p } = at(c);
    if (to === 'cause' && !p.empty && !p.raised && p.level === 'B') return refs.some((r) => r.kind === 'bar' && tree.parent(r)) ? null : 'baro.pass.bars.pickOne';
    return oldRowOff(level, p); };
  const open = (c: CmdCtx) => { const u = unitOf(kind); if (u) ensure(c, unitOf, u, kind); else c.open?.(kind); };
  return {
    when: off,
    label: (c) => { const { refs, p } = at(c); const roll = refs.some((r) => r.kind === 'roll'), bar = !p.empty && !p.raised && p.level === 'B';
      return t(to === 'cause' ? (bar ? 'baro.pass.cause.bars' : roll ? 'baro.pass.cause.roll' : 'baro.c.go.cause')
        : roll || bar ? 'baro.pass.eq.roll' : refs.some((r) => r.kind === 'product') ? 'baro.pass.eq.model' : 'baro.c.go.eq'); },
    run: (c) => { if (off(c)) return; const { refs, p } = at(c);
      if (to === 'cause' && !p.empty && !p.raised && p.level === 'B') {
        const rolls = uniq(refs.filter((r) => r.kind === 'bar').map((b) => tree.parent(b)).filter((r): r is TargetRef => !!r));
        if (rolls.length) { c.pickAll?.(rolls); c.say?.(t('baro.pass.roll.said', { n: rolls.length })); } }
      open(c); },
  };
}
