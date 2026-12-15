// U-202 (검토 S7-163f §1-2 · §1-3): the '돌려 보기' buttons — the cameras to turn (one or several, pressed on) and the angle
// (off · 90° · 180° · 270°) — the same row in the FP continuous chart and the animation, on the group's one value. With no
// camera chosen the angles are off and say why. And the head while on: what is turned · shown only · [끄기].
import type { ReactNode } from 'react';
import { CAMS, DEGS, type TurnDeg } from '../../lib/turnRun';

type W = (key: string, slots: Record<string, string | number>, fallback: string) => string;

export function TurnBar({ turn, set, w, more, off }: { turn: { cams: string[]; deg: TurnDeg }; set: (cams: string[], deg: TurnDeg) => void; w: W; more?: ReactNode;
  /** 검토 S7-169 §1: why the angles cannot be pressed now (the mirror '뒤집어 보기' on — never both at once) · null: they can. */ off?: string | null }) {
  const none = !turn.cams.length || !!off;
  const flip = (c: string) => { const cams = turn.cams.includes(c) ? turn.cams.filter((x) => x !== c) : [...turn.cams, c].sort(); set(cams, cams.length ? turn.deg : 0); };
  return (
    <div className="row small turn-bar" data-testid="turn-bar" data-cams={turn.cams.join(',')} data-deg={turn.deg} style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap', padding: '2px 8px' }}>
      <span className="muted">{w('baro.turn.cams', {}, '돌릴 카메라')}</span>
      {CAMS.map((c) => (
        <button key={c} type="button" className={`core-btn t-body${turn.cams.includes(c) ? ' on' : ''}`} aria-pressed={turn.cams.includes(c)} data-testid={`turn-cam-${c}`} onClick={() => flip(c)}>{c}</button>))}
      <span className="muted" style={{ marginLeft: 8 }}>{w('baro.turn.deg', {}, '돌려 보기')}</span>
      {DEGS.map((g) => (
        <button key={g} type="button" className={`core-btn t-body${turn.deg === g ? ' on' : ''}`} aria-pressed={turn.deg === g} data-testid={`turn-deg-${g}`} disabled={none && g !== 0}
          title={none && g !== 0 ? off ?? w('baro.turn.noCam', {}, '돌릴 카메라를 먼저 고르세요') : undefined} onClick={() => set(turn.cams, g)}>
          {g === 0 ? w('baro.turn.off', {}, '끔') : `${g}°`}</button>))}
      {none && <span className="muted" data-testid="turn-why">{off ?? w('baro.turn.noCam', {}, '돌릴 카메라를 먼저 고르세요')}</span>}
      {more}
    </div>);
}

/** The head while on: '돌려 보기 — FP1 · FP3 90° · 보이기만(판정 · 등급 그대로)' + [끄기] (+ what is hidden on the turned rows). */
// 검토 S8-8 R-2: the rule in one line beside the head (a camera's (x, y) turned about its image centre — every value kind)
const TURN_RULE: Record<number, string> = { 90: '90°: X ← −Y · Y ← X', 180: '180°: X ← −X · Y ← −Y', 270: '270°: X ← Y · Y ← −X' };
export function TurnHead({ turn, off, w, hidden, whatif }: { turn: { cams: string[]; deg: TurnDeg }; off: () => void; w: W; hidden?: string | null;
  /** rc7 M1 §2-3: '만약 보기에서 등급 ▸' — M1 on that camera · angle · these rolls (one camera at a time: several → off with the reason) · none: not offered. */
  whatif?: ((cam: string, deg: TurnDeg) => void) | null }) {
  if (!turn.deg || !turn.cams.length) return null;
  return (
    <div className="row small turn-head" data-testid="turn-head" data-cams={turn.cams.join(',')} data-deg={turn.deg} style={{ gap: 8, alignItems: 'center', padding: '2px 8px', flexWrap: 'wrap' }}>
      <b>{w('baro.turn.head', { cams: turn.cams.join(' · '), deg: turn.deg }, `돌려 보기 — ${turn.cams.join(' · ')} ${turn.deg}° · 보이기만(판정 · 등급 그대로)`)}</b>
      <span className="muted" data-testid="turn-rule">{w(`baro.turn.rule.${turn.deg}`, {}, TURN_RULE[turn.deg] ?? '')}</span>
      <button type="button" className="core-btn t-body" data-testid="turn-off" onClick={off}>{w('baro.turn.stop', {}, '끄기')}</button>
      {whatif && <button type="button" className="core-btn t-body" data-testid="turn-whatif" disabled={turn.cams.length !== 1}
        title={turn.cams.length !== 1 ? w('baro.turn.whatifOne', {}, '만약 보기는 카메라 하나씩 — 카메라 하나만 고르세요') : undefined}
        onClick={() => whatif(turn.cams[0], turn.deg)}>{w('baro.anim.turn.whatif', {}, '만약 보기에서 등급 ▸')}</button>}
      {hidden && <span className="muted" data-testid="turn-hidden">{hidden}</span>}
    </div>);
}
