// 검토 S7-152a §1-3 · U-181 의 넘김 꼴(잇기 대조표 E8 · E12 · E13 · E14 · R6): what a window shows — its metric · phenomenon · colour —
// carried to the window opened from it. The source sets it when its cell · point · row menu opens (or a row is pressed); a window
// of the named kinds OPENED within TTL takes it once (on its mount — an open window is never changed by a press elsewhere: that
// is rc7's G8), sets those options and says '{from}에서 넘어옴 · {what} · [대상대로]' — the button puts its options back.
import { useEffect, useRef, useState } from 'react';
import { t } from '../core/terms';
import { TTL } from './carry';

export type OptCarry = { id: number; kinds: string[]; opts: Record<string, string>; from: string; what: string; at: number };
let cur: OptCarry | null = null, n = 0;
export function setOptCarry(c: Omit<OptCarry, 'id' | 'at'>, now = Date.now()): OptCarry { cur = { ...c, id: ++n, at: now }; return cur; }
export const optCarryNow = (now = Date.now()): OptCarry | null => (cur && now - cur.at < TTL ? cur : null);
export function takeOptCarry(kind: string, now = Date.now()): OptCarry | null { const c = optCarryNow(now); if (!c || !c.kinds.includes(kind)) return null; cur = null; return c; }
export const _resetOptCarry = () => { cur = null; n = 0; };

/** rc7 M1: the 만약 보기 window given M1 (camera 'FPn' · turn · the span's rolls) — the turn card and the animation's '돌려 보기'. */
export function m1Carry(cam: string, turn: number, rolls: string[], from: string): OptCarry {
  const c = Math.max(0, Number(cam.replace(/\D/g, '')) - 1);
  return setOptCarry({ kinds: ['whatif'], opts: { steps: JSON.stringify([{ kind: 'M1', cam: c, turn, rolls }]) }, from, what: t('baro.wi.m1.what', { cam, deg: turn }) });
}

/** 검토 S8-9a Q-3: the 요인 폭포's 만약 → the 만약 보기 window — P2 with the factors taken out (keep 0 %) as its chip (computed on [계산]). */
export function p2Carry(factors: string[], from: string): OptCarry {
  return setOptCarry({ kinds: ['whatif'], opts: { steps: JSON.stringify([{ kind: 'P2', factors, keep: 0 }]) }, from, what: t('baro.wf.carry', { f: factors.map((f) => f.replace(/^f_/, '')).join(' · ') }) });
}

/** A metric of the equipment windows (관리도 · 타임라인 · 레벨 기여) → the roll matrix's (its group option `metric` — MX_GROUPS). */
export const MATRIX_METRIC: Record<string, string> = {
  final_grade: 'final_grade', le_c: 'r_le_c', le_b: 'r_le_b', d_bars: 'r_D', a_bars: 'r_A', score: 'quality_score', final_margin: 'final_margin', first_drop: 'first_drop',
  main_factor: 'main_factor', Tilt: 'Tilt', Tilt_MD: 'Tilt_MD', Tilt_CD: 'Tilt_CD', Bow: 'Bow', Zigzag: 'Zigzag', BSI: 'BSI', Twist: 'Twist', Scale: 'Scale', Envelope: 'Envelope',
  tilt_x_um_per_layer: 'Tilt_MD', tilt_y_um_per_layer: 'Tilt_CD', bow_um: 'Bow', twist_um_per_100: 'Twist', zigzag_um_per_100: 'Zigzag', scale_profile_um: 'Scale', envelope_rms_um: 'Envelope',
};

/** Taken once on the window's mount: the options set · what was there before kept for [대상대로]. */
export function useOptCarry(kind: string, opt: Record<string, unknown>, setOpt: (k: string, v: unknown) => void): { c: OptCarry; back: () => void } | null {
  const [got, setGot] = useState<{ c: OptCarry; prev: Record<string, unknown> } | null>(null);
  const once = useRef(false);
  useEffect(() => {
    if (once.current) return; once.current = true;
    const c = takeOptCarry(kind);
    if (!c) return;
    const prev = Object.fromEntries(Object.keys(c.opts).map((k) => [k, opt[k]]));
    for (const [k, v] of Object.entries(c.opts)) setOpt(k, v);
    setGot({ c, prev });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!got) return null;
  return { c: got.c, back: () => { for (const [k, v] of Object.entries(got.prev)) setOpt(k, v ?? null); setGot(null); } };
}

export function OptCarryLine({ oc, testid = 'opt-carried' }: { oc: { c: OptCarry; back: () => void } | null; testid?: string }) {
  if (!oc) return null;
  return (
    <div className="small" data-testid={testid} data-from={oc.c.from} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '2px 4px' }}>
      <span>{t('baro.optCarry.line', { from: oc.c.from, what: oc.c.what })}</span>
      <button type="button" className="core-link t-body" data-testid={`${testid}-back`} onClick={oc.back}>{t('baro.cause.carried.back')}</button>
    </div>);
}
