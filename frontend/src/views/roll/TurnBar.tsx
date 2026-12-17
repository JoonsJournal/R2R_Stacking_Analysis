// U-202 (검토 S7-163f §1-2 · §1-3) · U-212 (검토 S8-19a §2-4 · §2-5): the '돌려 보기' buttons — each camera its own four
// (off · 90° · 180° · 270°) and '넷 모두' (the four cameras at one angle) — the same row in the FP continuous chart and the
// animation, on the group's one value. And the head while on: what is turned (each camera its angle) · shown only · [끄기].
import type { ReactNode } from 'react';
import { CAMS, DEGS, allAt, degOf, degsSig, turnedCams, usedDegs, withDeg, type TurnDeg, type TurnDegs, type TurnOn } from '../../lib/turnRun';

type W = (key: string, slots: Record<string, string | number>, fallback: string) => string;

/** The buttons' data marks: `data-degs` 'FP1:180,FP3:90' · `data-cams` the turned cameras · `data-deg` only when at most one
 *  angle is used (none: 0 · several: not written). */
const marks = (turn: TurnOn): Record<string, string | number> => {
  const gs = usedDegs(turn);
  return { 'data-degs': degsSig(turn), 'data-cams': turnedCams(turn).join(','), ...(gs.length <= 1 ? { 'data-deg': gs[0] ?? 0 } : {}) };
};
/** 'FP1 180° · FP3 90°' — each turned camera with its angle, in name order. */
export const turnList = (turn: TurnOn): string => turnedCams(turn).map((c) => `${c} ${degOf(turn, c)}°`).join(' · ');
const GROUP = { display: 'inline-flex', gap: 2, alignItems: 'center', whiteSpace: 'nowrap', marginLeft: 6 } as const; // (a camera's four stay together — the row wraps between cameras, never scrolls)

export function TurnBar({ turn, set, w, more, off }: { turn: TurnOn; set: (degs: TurnDegs) => void; w: W; more?: ReactNode;
  /** 검토 S7-169 §1: why the angles cannot be pressed now (the mirror '뒤집어 보기' on — never both at once) · null: they can. */ off?: string | null }) {
  const four = CAMS.map((c) => degOf(turn, c)), allDeg = four.every((g) => g === four[0]) ? four[0] : null; // (the four at one angle — '넷 모두' shows it pressed)
  const btn = (g: TurnDeg, on: boolean, testid: string, press: () => void) => (
    <button key={g} type="button" className={`core-btn t-body${on ? ' on' : ''}`} aria-pressed={on} data-testid={testid} disabled={!!off && g !== 0}
      title={off && g !== 0 ? off : undefined} onClick={press}>{g === 0 ? w('baro.turn.off', {}, '끔') : `${g}°`}</button>);
  return (
    <div className="row small turn-bar" data-testid="turn-bar" {...marks(turn)} style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap', padding: '2px 8px' }}>
      <span className="muted">{w('baro.turn.deg', {}, '돌려 보기')}</span>
      {CAMS.map((c) => (
        <span key={c} role="group" aria-label={c} data-testid={`turn-group-${c}`} data-deg={degOf(turn, c)} style={GROUP}>
          <span style={{ marginRight: 2 }}>{c}</span>
          {DEGS.map((g) => btn(g, degOf(turn, c) === g, `turn-deg-${c}-${g}`, () => set(withDeg(turn, c, g))))}
        </span>))}
      <span role="group" aria-label={w('baro.turn.all', {}, '넷 모두')} data-testid="turn-group-all" style={GROUP}>
        <span className="muted" style={{ marginRight: 2 }}>· {w('baro.turn.all', {}, '넷 모두')}</span>
        {DEGS.map((g) => btn(g, allDeg === g, `turn-all-${g}`, () => set(allAt(CAMS, g))))}
      </span>
      {off && <span className="muted" data-testid="turn-why">{off}</span>}
      {more}
    </div>);
}

/** The head while on: '돌려 보기 — FP1 180° · FP3 90° · 보이기만(판정 · 등급 그대로)' + [끄기] (+ what is hidden on the turned rows). */
// 검토 S8-8 R-2: the rule beside the head (a camera's (x, y) turned about its image centre — every value kind) — U-212: one for
// each angle in use
const TURN_RULE: Record<number, string> = { 90: '90°: X ← −Y · Y ← X', 180: '180°: X ← −X · Y ← −Y', 270: '270°: X ← Y · Y ← −X' };
export function TurnHead({ turn, off, w, hidden, whatif }: { turn: TurnOn; off: () => void; w: W; hidden?: string | null;
  /** rc7 M1 §2-3: '만약 보기에서 등급 ▸' — M1 on that camera · angle · these rolls (one camera at a time: several → off with the reason) · none: not offered. */
  whatif?: ((cam: string, deg: TurnDeg) => void) | null }) {
  const cams = turnedCams(turn);
  if (!cams.length) return null;
  const list = turnList(turn);
  return (
    <div className="row small turn-head" data-testid="turn-head" {...marks(turn)} style={{ gap: 8, alignItems: 'center', padding: '2px 8px', flexWrap: 'wrap' }}>
      <b>{w('baro.turn.headPer', { list }, `돌려 보기 — ${list} · 보이기만(판정 · 등급 그대로)`)}</b>
      <span className="muted" data-testid="turn-rule" style={{ display: 'inline-flex', gap: 12, flexWrap: 'wrap' }}>{usedDegs(turn).map((g) => (
        <span key={g} data-testid={`turn-rule-${g}`}>{w(`baro.turn.rule.${g}`, {}, TURN_RULE[g] ?? '')}</span>))}</span>
      <button type="button" className="core-btn t-body" data-testid="turn-off" onClick={off}>{w('baro.turn.stop', {}, '끄기')}</button>
      {whatif && <button type="button" className="core-btn t-body" data-testid="turn-whatif" disabled={cams.length !== 1}
        title={cams.length !== 1 ? w('baro.turn.whatifOneTurn', {}, '만약 보기는 카메라 하나씩 — 하나만 돌리세요') : undefined}
        onClick={() => whatif(cams[0], degOf(turn, cams[0]))}>{w('baro.anim.turn.whatif', {}, '만약 보기에서 등급 ▸')}</button>}
      {hidden && <span className="muted" data-testid="turn-hidden">{hidden}</span>}
    </div>);
}
