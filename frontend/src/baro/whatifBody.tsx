// 만약 보기 걸음 3 (S7_rc6_걸음0_만약보기 §4): the window — the assumptions (M2 camera shake → a target σ · M4 the Datum again ·
// P1 the meander → a target µm · P2 factors by how much) · computed on [계산] only (a long job — U-166 ④) · ① the head's numbers
// and the assumption's line · ② the grade flow (lines — thickness = bars · up blue · down orange · same faint) · ③ the 4 × 4
// table (now × assumed) · ④ the target curve (M2: seven targets from now down to the floor). Every picture says
// '가정 — 실제 판정이 아님'. Read only — the stored grades never change.
import { PLATE_BL, PLATE_OR, plateOn } from '../lib/cardPlate';
import { PlatePanel } from '../views/cause/platePanel';
import { WhatifFirst } from './whatifFirst';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { saveCardPng } from '../lib/cardPng';
import type { Analysis } from './server';
import { useResult, type Question } from '../core/results';
import { t } from '../core/terms';
import { cellWhy } from '../core/frame';
import type { BodyProps } from '../core/windows/kind';
import { gradeColor } from '../lib/grade';
import { Wi7Matrix } from './wi7Matrix';
import { OptCarryLine, useOptCarry } from './optCarry';
import { WhatifM1Bar } from './whatifM1Bar';

const GR = ['A', 'B', 'C', 'D'] as const;
const SR_ONLY = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const; // (seen by checks and screen readers · not by the eye)
type Step = { kind: 'M1'; cam: number; turn: 90 | 180 | 270; rolls?: string[] } | { kind: 'M2'; cam: number; axis: number; target: number } | { kind: 'M4' } | { kind: 'P1'; target: number } | { kind: 'P4'; keep: number } | { kind: 'P2'; factors: string[]; keep: number };
type Answer = { key: string; label: string; n: number; defn?: { steps: (Step & { eq_sigma?: number; sigma_c?: number | null })[] }; flow: Record<string, Record<string, number>>; le_b: [number | null, number | null]; le_c: [number | null, number | null];
  up: number; down: number; same: number; left: Record<string, number>; outside?: number;
  between?: { state: string; why?: string; keep?: number; x0?: number | null; x1?: number | null; y0?: number | null; y1?: number | null; c_x?: number | null; c_y?: number | null; c_x_why?: string | null; c_y_why?: string | null }; bars?: { uid: string; roll: string; grade0: string; grade1: string }[] };
const FACTORS = ['f_tilt', 'f_bow', 'f_zigzag', 'f_scale_drift', 'f_scale_profile', 'f_twist', 'f_envelope', 'f_scale_jitter', 'f_rotation_jitter', 'f_residual'];

const qs = (o: Record<string, unknown>) => new URLSearchParams(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, JSON.stringify(v)]))).toString();
/** The registered analysis: prepare = start the run (or find its file) · url = its answer (the key reckoned on the server). */
export const ASSUME_RUN: Analysis = {
  url: (q) => `/assume/answer?${qs({ scope: q.cond?.scope ?? {}, scenario: q.cond?.scenario ?? {} })}`,
  prepare: (q) => `/assume/prepare?${qs({ scope: q.cond?.scope ?? {}, scenario: q.cond?.scenario ?? {} })}`,
};

const pct = (v: number | null | undefined) => (v == null ? '—' : `${(v * 100).toFixed(1)} %`);
const stepWord = (s: Step) => (s.kind === 'M1' ? t('baro.wi.m1', { cam: `FP${s.cam + 1}`, deg: s.turn }) : s.kind === 'M2' ? t('baro.wi.m2', { cam: `FP${s.cam + 1}`, ax: s.axis ? 'Y' : 'X', v: s.target })
  : s.kind === 'M4' ? t('baro.wi.m4') : s.kind === 'P1' ? t('baro.wi.p1', { v: s.target }) : s.kind === 'P4' ? t('baro.wi.p4', { k: Math.round(s.keep * 100) }) : t('baro.wi.p2', { n: s.factors.length, k: Math.round(s.keep * 100) }));

export function WhatifBody({ resolved, win, pick, pickMany, opt, setOpt, open, report }: BodyProps) {
  useEffect(() => { report?.({ line: t('baro.whatif.trial') }); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- (검토 S7-150 ③: '시험' in the head — as 성분 비교 in rc4)
  const rolls = resolved.units.filter((u) => u.ref.kind === 'roll').map((u) => u.ref.id);
  const root = resolved.units[0]?.ref.root ?? null;
  const [eq, product] = (rolls[0] ?? '').split('|');
  const scope = useMemo(() => ({ eq, product, rolls: rolls.map((r) => r.split('|').slice(2).join('|')) }), [eq, product, rolls.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const [steps, setSteps0] = useState<Step[]>(() => { try { return JSON.parse(String(opt.steps || '[]')) as Step[]; } catch { return []; } }); // (kept with the window)
  // (12/12: the window's option set outside the state's updater — React runs that during render, and setOpt is the frame's
  //  state: 'Cannot update FrameApp while rendering WhatifBody' in the dev build)
  const stepsNow = useRef(steps); stepsNow.current = steps;
  const setSteps = (f: (xs: Step[]) => Step[]) => { const v = f(stepsNow.current); stepsNow.current = v; setSteps0(v); setOpt('steps', JSON.stringify(v)); };
  // (a window put elsewhere — arranged · a tab — is made again: a result had (its key kept) is asked again, the server keeps it)
  const [asked, setAsked] = useState<{ scope: typeof scope; steps: Step[] } | null>(() => (opt.assume && eq ? { scope, steps } : null));
  const sameScope = !!asked && JSON.stringify(asked.scope) === JSON.stringify(scope); // (another model · rolls picked: the answer asked for others is not shown here — [계산] again)
  const q = useMemo<Question | null>(() => (root && asked && sameScope ? { what: 'assume.run', root, target: resolved.key, cond: { scope: asked.scope, scenario: { steps: asked.steps } } } : null), [root, asked, sameScope, resolved.key]);
  const r = useResult(win, q, 'sum');
  const d = (r.cell?.data ?? null) as Answer | null;
  // (⑤: the result's key kept as the window's option — the roll matrix opened from here carries it)
  useEffect(() => { if (d?.key && !String(opt.assume ?? '').startsWith(`${d.key}|`)) setOpt('assume', `${d.key}|changed`); }, [d?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const oc = useOptCarry('whatif', opt, setOpt); // (rc7 M1: from the turn card · the animation's '돌려 보기' — M1 with that camera · turn · span)
  useEffect(() => { const s = String(opt.steps || '[]'); if (s !== JSON.stringify(steps)) { try { setSteps0(JSON.parse(s) as Step[]); } catch { /* as it is */ } } }, [opt.steps]); // eslint-disable-line react-hooks/exhaustive-deps
  const has = (k: Step['kind']) => steps.some((s) => s.kind === k);
  const put = (s: Step) => setSteps((xs) => [...xs.filter((x) => x.kind !== s.kind), s]);
  const drop = (k: Step['kind']) => setSteps((xs) => xs.filter((x) => x.kind !== k));
  const m1 = steps.find((s) => s.kind === 'M1') as Extract<Step, { kind: 'M1' }> | undefined;
  const m2 = steps.find((s) => s.kind === 'M2') as Extract<Step, { kind: 'M2' }> | undefined;
  const p1 = steps.find((s) => s.kind === 'P1') as Extract<Step, { kind: 'P1' }> | undefined;
  const p2 = steps.find((s) => s.kind === 'P2') as Extract<Step, { kind: 'P2' }> | undefined;
  const box = useRef<HTMLDivElement>(null);
  // (S8-2 W-c: the list under the chips — folded when an assumption is chosen · open when none · 검토 S8-27c ④: once pressed, kept
  //  with the window (option stepsOpen '1' · '0' — the first state too) — a window taken down and drawn again (another tab) opens it as it was)
  const [showSteps, setShowSteps0] = useState(() => (opt.stepsOpen === '1' ? true : opt.stepsOpen === '0' ? false : steps.length === 0));
  const flipSteps = () => { const v = !showSteps; setShowSteps0(v); setOpt('stepsOpen', v ? '1' : '0'); };
  useEffect(() => { if (opt.stepsOpen !== '1' && opt.stepsOpen !== '0') setOpt('stepsOpen', showSteps ? '1' : '0'); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- (the first state kept too: a box ticked after it leaves the list open)
  // (걸음 0 판 8 §3: an M1 result — the bars' twist place now · assumed for the matrix's [비틀림]; asked once per result key)
  const [twistPct, setTwistPct] = useState<Record<string, [number | null, number | null]> | null>(null);
  const [twistRaw, setTwistRaw] = useState<Record<string, (number | null)[]> | null>(null); // (rc10 판 8 §2-1: [twist0, twist1, tilt0, tilt1] — the same answer)
  const dKey = (d as { key?: string } | null)?.key ?? null;
  useEffect(() => {
    setTwistPct(null); setTwistRaw(null);
    if (!dKey || !root || !steps.some((s) => s.kind === 'M1')) return;
    let live = true;
    fetch(`/api/assume/bars?dataset=${encodeURIComponent(root)}&key=${encodeURIComponent(dKey)}`).then((x) => (x.ok ? x.json() : null))
      .then((j: { twist_pct?: Record<string, [number | null, number | null]>; twist?: Record<string, (number | null)[]> } | null) => { if (live) { setTwistPct(j?.twist_pct ?? null); setTwistRaw(j?.twist ?? null); } }).catch(() => {});
    return () => { live = false; };
  }, [dKey, root]); // eslint-disable-line react-hooks/exhaustive-deps
  const fifth = plateOn('first') ? <WhatifFirst scope={scope} chips={steps as unknown as { kind: string; [k: string]: unknown }[]} root={root} name={(x) => stepWord(x as unknown as Step)} onAdd={(x) => put(x as unknown as Step)}
        onPick={(us) => { if (!root) return; const refs = us.slice(0, 200).map((u) => ({ root, kind: 'bar', id: u })); if (pickMany) pickMany(refs); else refs.forEach((x, i) => pick(x, i ? { ctrl: true } : {})); }} /> : null; // (S8-6a §2 · S8-7 F-2: ⑤ — at the top before a result · beside ⑥ with one)
  if (!eq) return <div className="small muted" data-testid="whatif-body" style={{ padding: 12 }}>{t('baro.wi.pick')}</div>;
  return (
    <div ref={box} className="small" data-testid="whatif-body" data-key={d?.key ?? ''} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 10 }}>
      <div data-testid="whatif-label" style={{ fontWeight: 700, color: 'var(--status-warn)', marginBottom: 6 }}>{t('baro.wi.label')}</div>
      <OptCarryLine oc={oc} testid="whatif-carried" />
      {/* (rc8 판 7: the chosen assumptions in one line as the plate — a chip each with × · [+ 가정 더하기] opens the list below) */}
      <div className="row" data-testid="wi7-chips" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
        {steps.map((x) => <span key={x.kind} data-testid="wi7-chip" data-kind={x.kind} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: `1.5px solid ${PLATE_BL}`, borderRadius: 14, padding: '3px 10px', fontSize: 14 }}>
          {stepWord(x)}<button type="button" className="core-btn t-body" data-testid="wi7-chip-x" aria-label={t('baro.wi7.drop')} title={t('baro.wi7.drop')} onClick={() => drop(x.kind)} style={{ padding: '0 4px', minHeight: 0, border: 0, background: 'transparent' }}>×</button></span>)}
        <button type="button" className="core-btn t-body" data-testid="wi7-add" aria-expanded={showSteps} onClick={flipSteps}>{showSteps ? t('baro.wi7.addClose') : t('baro.wi7.add')}</button>
      </div>
      <div data-testid="whatif-steps" hidden={!showSteps} style={{ display: showSteps ? 'grid' : 'none', gridTemplateColumns: 'max-content 1fr', gap: '4px 10px', alignItems: 'center', marginBottom: 8 }}>
        <label><input type="checkbox" data-testid="wi-m1" checked={has('M1')} onChange={(e) => (e.target.checked ? put({ kind: 'M1', cam: 2, turn: 90 }) : drop('M1'))} /> {t('baro.wi.m1h')}</label>
        <span>{m1 && <>{/* (rc7 M1: a camera turned θ — the span's rolls come from the turn card; none: every roll here) */}
          <select className="core-input t-body" data-testid="wi-m1-cam" value={m1.cam} onChange={(e) => put({ ...m1, cam: Number(e.target.value) })}>{[0, 1, 2, 3].map((c) => <option key={c} value={c}>FP{c + 1}</option>)}</select>
          <select className="core-input t-body" data-testid="wi-m1-turn" value={m1.turn} onChange={(e) => put({ ...m1, turn: Number(e.target.value) as 90 | 180 | 270 })}>{[90, 180, 270].map((d) => <option key={d} value={d}>{d}°</option>)}</select>
          {m1.rolls?.length ? <span className="muted" data-testid="wi-m1-span"> {t('baro.wi.m1.span', { n: m1.rolls.length })}</span> : null}</>}</span>
        <label><input type="checkbox" data-testid="wi-m2" checked={has('M2')} onChange={(e) => (e.target.checked ? put({ kind: 'M2', cam: 0, axis: 0, target: 1 }) : drop('M2'))} /> {t('baro.wi.m2h')}</label>
        <span>{m2 && <>
          <select className="core-input t-body" data-testid="wi-m2-cam" value={m2.cam} onChange={(e) => put({ ...m2, cam: Number(e.target.value) })}>{[0, 1, 2, 3].map((c) => <option key={c} value={c}>FP{c + 1}</option>)}</select>
          <select className="core-input t-body" data-testid="wi-m2-axis" value={m2.axis} onChange={(e) => put({ ...m2, axis: Number(e.target.value) })}><option value={0}>X</option><option value={1}>Y</option></select>
          {' '}{t('baro.wi.target')} <input className="core-input t-body" type="number" step="0.1" min="0" data-testid="wi-m2-target" value={m2.target} style={{ width: 70 }} onChange={(e) => put({ ...m2, target: Number(e.target.value) })} /> µm</>}</span>
        <label><input type="checkbox" data-testid="wi-m4" checked={has('M4')} onChange={(e) => (e.target.checked ? put({ kind: 'M4' }) : drop('M4'))} /> {t('baro.wi.m4h')}</label><span />
        <label><input type="checkbox" data-testid="wi-p1" checked={has('P1')} onChange={(e) => (e.target.checked ? put({ kind: 'P1', target: 0 }) : drop('P1'))} /> {t('baro.wi.p1h')}</label>
        <span>{p1 && <>{t('baro.wi.target')} ± <input className="core-input t-body" type="number" step="0.5" min="0" data-testid="wi-p1-target" value={p1.target} style={{ width: 70 }} onChange={(e) => put({ ...p1, target: Number(e.target.value) })} /> µm</>}</span>
        <label><input type="checkbox" data-testid="wi-p4" checked={has('P4')} onChange={(e) => (e.target.checked ? put({ kind: 'P4', keep: 0.5 }) : drop('P4'))} /> {t('baro.wi.p4h')}</label>
        <span>{(() => { const p4 = steps.find((x) => x.kind === 'P4') as Extract<Step, { kind: 'P4' }> | undefined; return p4 && <>{t('baro.wi.keep')} <input className="core-input t-body" type="number" min="0" max="100" step="10" data-testid="wi-p4-keep" value={Math.round(p4.keep * 100)} style={{ width: 60 }} onChange={(e) => put({ kind: 'P4', keep: Math.min(1, Math.max(0, Number(e.target.value) / 100)) })} /> %</>; })()}</span>
        <label><input type="checkbox" data-testid="wi-p2" checked={has('P2')} onChange={(e) => (e.target.checked ? put({ kind: 'P2', factors: ['f_tilt'], keep: 0 }) : drop('P2'))} /> {t('baro.wi.p2h')}</label>
        <span>{p2 && <>
          <select className="core-input t-body" multiple data-testid="wi-p2-factors" value={p2.factors} size={3} onChange={(e) => put({ ...p2, factors: [...e.target.selectedOptions].map((o) => o.value) })}>{FACTORS.map((f) => <option key={f} value={f}>{f.slice(2)}</option>)}</select>
          {' '}{t('baro.wi.keep')} <input className="core-input t-body" type="number" min="0" max="100" step="10" data-testid="wi-p2-keep" value={Math.round(p2.keep * 100)} style={{ width: 60 }} onChange={(e) => put({ ...p2, keep: Number(e.target.value) / 100 })} /> %</>}</span>
      </div>
      <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 8 }}>
        <button type="button" className="core-btn t-body" data-testid="whatif-go" disabled={!steps.length} onClick={() => setAsked({ scope, steps: [...steps] })}>{t('baro.wi.go')}</button>
        <span className="muted">{steps.map(stepWord).join(' · ') || t('baro.wi.none')}</span>
        {d && <button type="button" className="core-btn t-body" data-testid="whatif-png" onClick={() => { if (box.current) void saveCardPng(box.current, `만약보기_${eq}_${product}`); }}>{t('baro.wi.png')}</button>}{/* (§4: the picture — the label is inside it) */}
        {d && root && <a className="core-btn t-body" data-testid="whatif-xlsx" href={`/api/assume/result.xlsx?dataset=${encodeURIComponent(root)}&key=${d.key}`} download>{t('baro.wi.xlsx')}</a>}
        {d && open && <button type="button" className="core-btn t-body" data-testid="whatif-matrix" onClick={() => open('rollmatrix')}>{t('baro.wi.matrix')}</button>}{/* (⑤: the roll matrix in 지금 · 가정 · 바뀐 것만) */}
      </div>
      {asked && !d && <div className="muted" data-testid="whatif-wait">{r.cell?.state === 'failed' ? cellWhy(r.cell.why) : t('baro.wi.wait')}</div>}
      {!d && fifth}
      <div style={{ minWidth: 0 }}>
      {d && <Result fifth={fifth} d={d} twist={twistPct} onMatrix={open ? () => open('rollmatrix') : undefined}
        onBars={(us) => { if (!root) return; const refs = us.slice(0, 200).map((u) => ({ root, kind: 'bar', id: u })); if (pickMany) pickMany(refs); else refs.forEach((x, i) => pick(x, i ? { ctrl: true } : {})); }}
        third={m2 ? <PlatePanel testid="wi7-p3" title={t('baro.wi7.p3')}><Curve auto scope={scope} cam={m2.cam} axis={m2.axis} root={root} target={m2.target} onTarget={plateOn('m2handle') ? (v) => put({ ...m2, target: v }) : undefined} /></PlatePanel> : undefined}
        onPick={(from, to) => { const us = (d.bars ?? []).filter((b) => b.grade0 === from && b.grade1 === to).map((b) => b.uid); if (!root) return; // (②③ → those bars are the pick — §6 나)
        const refs = us.slice(0, 200).map((u) => ({ root, kind: 'bar', id: u })); if (pickMany) pickMany(refs); else refs.forEach((x, i) => pick(x, i ? { ctrl: true } : {})); }} />}
      </div>
      {m2 && !d && <PlatePanel testid="wi7-p3" title={t('baro.wi7.p3')}><Curve scope={scope} cam={m2.cam} axis={m2.axis} root={root} target={m2.target} onTarget={plateOn('m2handle') ? (v) => put({ ...m2, target: v }) : undefined} /></PlatePanel>}{/* (before [계산]: the curve alone — its button) */}
      {d && root && (() => { // (rc7 M1 ⑦: one bar now / turned back — the span's bars)
        const s1 = d.defn?.steps.find((x) => x.kind === 'M1') as Extract<Step, { kind: 'M1' }> | undefined;
        if (!s1) return null;
        const span = new Set((s1.rolls ?? []).map(String));
        const bs = (d.bars ?? []).filter((b) => !span.size || span.has(String(b.roll)));
        const allRolls: string[] = []; for (const b of d.bars ?? []) if (!allRolls.includes(String(b.roll))) allRolls.push(String(b.roll)); // (the matrix's row order — R01 …)
        return bs.length ? <WhatifM1Bar root={root} cam={s1.cam} turn={s1.turn} bars={bs} twistPct={twistPct} twistRaw={twistRaw} allRolls={allRolls} /> : null;
      })()}
    </div>);
}

function Result({ d, onPick, third, onMatrix, fifth, onBars, twist }: { d: Answer; /** 판 7 ④ (wi7matrix): bars picked from the matrix in the window */ onBars?: (uids: string[]) => void; /** 판 8 §3 */ twist?: Record<string, [number | null, number | null]> | null; /** S8-7 F-2: ⑤ beside ⑥ */ fifth?: ReactNode; onPick: (from: string, to: string) => void; /** S8-2 W-a: ③ in ① ②'s row */ third?: ReactNode; /** W-b: ④'s way — the roll matrix window */ onMatrix?: () => void }) {
  const left = Object.values(d.left ?? {}).reduce((a, b) => a + b, 0);
  // (검토 S7-143 §3-2: the lowest line that has bars — C, else B; nothing moved: said)
  const useC = (d.le_c[0] ?? 0) > 0 || (d.le_c[1] ?? 0) > 0, ln = useC ? d.le_c : d.le_b, g = useC ? 'C' : 'B';
  const dd = ln[0] != null && ln[1] != null ? (ln[1]! - ln[0]!) * 100 : null;
  const m2 = d.defn?.steps.find((x) => x.kind === 'M2') as (Extract<Step, { kind: 'M2' }> & { eq_sigma?: number; sigma_c?: number | null }) | undefined;
  const floor = m2?.sigma_c ?? null, reached = m2 ? Math.max(m2.target, floor ?? 0) : null;
  const leftTip = Object.entries(d.left ?? {}).map(([k, v]) => `${t(`baro.wi.why.${k}`)} ${v}`).join(' · ');
  // (rc7 M1 §2-3: 180° alone moves no grade — the rates see the size of the move; said, and ② ③ folded (no empty picture made large))
  const m1 = d.defn?.steps.find((x) => x.kind === 'M1') as Extract<Step, { kind: 'M1' }> | undefined;
  const only180 = !!m1 && m1.turn === 180 && (d.defn?.steps.length ?? 0) === 1 && d.up + d.down === 0;
  return (<>
    {m2 && m2.eq_sigma != null && <div data-testid="whatif-reach" data-reached={reached ?? ''} style={{ margin: '2px 0' }}>{m2.target < (floor ?? 0)
      ? t('baro.wi.reachFloor', { cam: `FP${m2.cam + 1}`, ax: m2.axis ? 'Y' : 'X', a: m2.eq_sigma.toFixed(1), b: (floor ?? 0).toFixed(1), want: m2.target })
      : t('baro.wi.reach', { cam: `FP${m2.cam + 1}`, ax: m2.axis ? 'Y' : 'X', a: m2.eq_sigma.toFixed(1), b: m2.target.toFixed(1) })}</div>}
    {!only180 && d.up + d.down > 0 && <div className="row" data-testid="wi7-band" style={{ gap: 28, alignItems: 'baseline', flexWrap: 'wrap', margin: '6px 0 4px' }}>
      <span><span style={{ fontSize: 15 }}>{t('baro.wi7.le', { g })} {pct(ln[0])} → </span><b style={{ fontSize: 30 }}>{pct(ln[1])}</b>{dd != null && <b style={{ fontSize: 16, marginLeft: 6, color: dd <= 0 ? PLATE_BL : PLATE_OR }}>{`${dd >= 0 ? '+' : '−'}${Math.abs(dd).toFixed(1)} %p`}</b>}</span>
      <span><span style={{ fontSize: 15 }}>{t('baro.wi7.up')} </span><b style={{ fontSize: 26, color: PLATE_BL }}>{`▲ ${d.up.toLocaleString()}`}</b></span>
      <span><span style={{ fontSize: 15 }}>{t('baro.wi7.down')} </span><b style={{ fontSize: 26, color: PLATE_OR }}>{`▼ ${d.down.toLocaleString()}`}</b></span>
      <span style={{ fontSize: 15 }}>{t('baro.wi7.same', { n: d.same.toLocaleString() })}</span>
    </div>}
    <div data-testid="whatif-head" data-up={d.up} data-down={d.down} data-same={d.same} data-left={left} style={!only180 && d.up + d.down > 0 ? SR_ONLY : { fontSize: 12, fontWeight: 500, color: 'var(--text-2)', margin: '2px 0 8px' }}>{/* (rc8 판 7: the numbers' band above says it large — this line stays for the old readers) */}
      {only180 ? <span data-testid="whatif-m1-180">{t('baro.wi.m1.180', { n: d.n })}</span> : d.up + d.down === 0 ? t('baro.wi.noChange', { n: d.n }) : t('baro.wi.head2', { g, c0: pct(ln[0]), c1: pct(ln[1]), dc: dd == null ? '—' : `${dd >= 0 ? '+' : ''}${dd.toFixed(1)}`, up: d.up, down: d.down, same: d.same })}
      {d.outside ? <>{' · '}<span data-testid="whatif-outside" data-n={d.outside}>{t('baro.wi.outside', { n: d.outside })}</span></> : null}
      {' · '}<span data-testid="whatif-left" title={leftTip} style={{ textDecoration: left ? 'underline dotted' : undefined, cursor: left ? 'help' : undefined }}>{t('baro.wi.left', { n: left })}</span>
    </div>
    {d.between && <Between b={d.between} />}
    {!only180 && <div style={{ display: 'grid', gridTemplateColumns: third ? 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: 12, marginTop: 8 }}>
      <PlatePanel testid="wi7-p1" title={t('baro.wi7.p1')}><Flow flow={d.flow} onPick={onPick} /></PlatePanel>
      <PlatePanel testid="wi7-p2" title={t('baro.wi7.p2')} foot={t('baro.wi7.p2foot', { up: d.up, down: d.down, same: d.same })}>
      <table className="core-table t-body" data-testid="whatif-table" style={{ borderCollapse: 'separate', borderSpacing: 4 }}>
        <thead><tr><th>{t('baro.wi.nowAs')}</th>{GR.map((g) => <th key={g}>{g}</th>)}</tr></thead>
        <tbody>{GR.map((a) => <tr key={a}><th>{a}</th>{GR.map((b) => { const n = d.flow?.[a]?.[b] ?? 0; const up = b < a, down = b > a;
          return <td key={b} data-testid="whatif-cell" data-nav-skip="" data-from={a} data-to={b} data-n={n} onClick={() => n && onPick(a, b)} style={{ cursor: n ? 'pointer' : undefined, textAlign: 'right', padding: '10px 14px', minWidth: 48, fontSize: 15, fontWeight: up || down ? 700 : 500, borderRadius: 4, color: n && (up || down) ? '#111827' : undefined, background: n ? (up ? PLATE_BL : down ? PLATE_OR : 'rgba(154,160,166,0.15)') : 'rgba(154,160,166,0.06)' }}
            title={up ? t('baro.wi.upTip') : down ? t('baro.wi.downTip') : ''}>{n || ''}</td>; })}</tr>)}</tbody>
      </table></PlatePanel>
      {third}
    </div>}
    <div className="muted" style={{ marginTop: 6 }}>{t('baro.wi.legend')}</div>
    {!only180 && d.up + d.down > 0 ? (() => {
      const m4 = plateOn('wi7matrix') && (d.bars ?? []).length > 0; // (걸음 0 판 7 ④ §1: the roll matrix inside the window — left half of the bottom row)
      const rest = <div style={{ display: 'grid', gridTemplateColumns: fifth || m4 ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)', gap: 12, alignItems: 'start' }}>
        {fifth}{/* (S8-2 W-b: ④ ⑤ drawn only with their numbers — ⑤ after step 0 · ④'s way is the button in ⑥) */}
        <PlatePanel testid="wi7-p6" title={t('baro.wi7.p6', { g })} foot={t('baro.wi7.p6foot')}>
          {onMatrix && !m4 && <div style={{ marginBottom: 6 }}><button type="button" className="core-btn t-body" data-testid="wi7-matrix" onClick={onMatrix}>{t('baro.wi.matrix')}</button></div>}
          <Dumbbell bars={d.bars ?? []} g={g} /></PlatePanel>
      </div>;
      return m4 ? <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 12, marginTop: 12, alignItems: 'start' }}>
        <PlatePanel testid="wi7-p4-panel" title={t('baro.wi7.m4.title')}><Wi7Matrix bars={d.bars ?? []} twist={twist} onBar={(u) => onBars?.([u])} onRoll={(us) => us.length && onBars?.(us)} onWindow={onMatrix} /></PlatePanel>
        {rest}</div> : <div style={{ marginTop: 12 }}>{rest}</div>;
    })() : fifth && <div style={{ marginTop: 12 }}>{fifth}</div>}
  </>);
}

/** ② the grade flow — now (left) → assumed (right); a line's thickness = its bars (the label on every picture). */
function Flow({ flow, onPick }: { flow: Answer['flow']; onPick: (from: string, to: string) => void }) {
  const W = 360, H = 290, top = 32, row = (H - top - 14) / 4; // (rc8 판 7 ①: larger — the panel's width · room above for the label and the top box's count)
  const sideMax = GR.reduce((m, g) => Math.max(m, GR.reduce((n, b) => n + (flow?.[g]?.[b] ?? 0), 0), GR.reduce((n, x) => n + (flow?.[x]?.[g] ?? 0), 0)), 1);
  const max = GR.flatMap((a) => GR.map((b) => flow?.[a]?.[b] ?? 0)).reduce((m, v) => Math.max(m, v), 1);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W * 1.4 }} data-testid="whatif-flow" role="img" aria-label={t('baro.wi.flowAria')}>
      <text x={0} y={11} fontSize={10} fill="var(--status-warn)">{t('baro.wi.label')}</text>
      {GR.map((g, i) => { const n0 = GR.reduce((m, b) => m + (flow?.[g]?.[b] ?? 0), 0), n1 = GR.reduce((m, a) => m + (flow?.[a]?.[g] ?? 0), 0), y = top + row * i + row / 2; // (rc8 판 7 ①: the bars per grade now · assumed at the two sides)
        const hOf = (n: number) => (n > 0 ? Math.max(14, row * 0.9 * (n / sideMax)) : 14), h0 = hOf(n0), h1 = hOf(n1); // (판 7 ①: a grade's box — its height = its bars)
        return <g key={g} data-testid="wi7-flow-side" data-g={g} data-n0={n0} data-n1={n1}>
          <rect x={2} y={y - h0 / 2} width={14} height={h0} rx={2} fill={n0 > 0 ? 'rgba(203,213,225,0.85)' : 'rgba(154,160,166,0.25)'} />
          <rect x={W - 16} y={y - h1 / 2} width={14} height={h1} rx={2} fill={n1 > 0 ? 'rgba(203,213,225,0.85)' : 'rgba(154,160,166,0.25)'} />
          <text x={9} y={y + 4} fontSize={11} fontWeight={700} fill="#111827" textAnchor="middle">{g}</text><text x={W - 9} y={y + 4} fontSize={11} fontWeight={700} fill="#111827" textAnchor="middle">{g}</text>
          {n0 > 0 && <text x={20} y={y - h0 / 2 - 2} fontSize={9} fill="currentColor" opacity={0.75}>{n0.toLocaleString()}</text>}{n1 > 0 && <text x={W - 20} y={y - h1 / 2 - 2} fontSize={9} fill="currentColor" opacity={0.75} textAnchor="end">{n1.toLocaleString()}</text>}</g>; })}
      <text x={20} y={H - 2} fontSize={9} fill="currentColor" opacity={0.7}>{t('baro.wi7.now')}</text><text x={W - 20} y={H - 2} fontSize={9} fill="currentColor" opacity={0.7} textAnchor="end">{t('baro.wi7.after')}</text>
      {GR.flatMap((a, i) => GR.map((b, j) => { const n = flow?.[a]?.[b] ?? 0; if (!n) return null;
        const y0 = top + row * i + row / 2, y1 = top + row * j + row / 2, col = j < i ? PLATE_BL : j > i ? PLATE_OR : 'rgba(154,160,166,0.6)';
        return <path key={a + b} data-testid="whatif-flowline" data-nav-skip="" style={{ cursor: 'pointer' }} onClick={() => onPick(a, b)} data-from={a} data-to={b} data-n={n} d={`M20 ${y0} C ${W / 2} ${y0}, ${W / 2} ${y1}, ${W - 20} ${y1}`} fill="none" stroke={col} strokeWidth={Math.max(1, (n / max) * 18)} opacity={0.85}><title>{`${a} → ${b}: ${n}`}</title></path>; }))}
    </svg>);
}

type CurveD = { n: number; now: { le_b: number | null; le_c: number | null }; points: { target: number; le_b: number | null; le_c: number | null }[]; eq: { sigma: number; sigma_c: number | null } };

/** ④ the target curve (M2) — seven targets from the equipment's σ now down to its floor σ_c (the part left with no fast shake):
 *  the B- and C-or-worse shares (a job · its file kept). The person's target: a line — below the floor it is said 'floor'. */
function Curve({ scope, cam, axis, root, target, onTarget, auto = false }: { scope: Record<string, unknown>; cam: number; axis: number; root: string | null; target: number; /** S8-2 W-a: asked at once (beside a result) */ auto?: boolean; /** S7-193a C · 판 7 ③: the handle — drag sets the target (0.1 µm) */ onTarget?: (v: number) => void }) {
  const [c, setC] = useState<CurveD | null>(null);
  const [busy, setBusy] = useState(false);
  const ds = root ? `?dataset=${encodeURIComponent(root)}` : '';
  const go = async () => {
    setBusy(true);
    try {
      const r = await (await fetch(`/api/assume/curve${ds}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scope, cam, axis }) })).json() as { key: string };
      for (let i = 0; i < 600; i++) {
        const g = await fetch(`/api/assume/curve${ds}${ds ? '&' : '?'}key=${r.key}`);
        if (g.ok) { setC(await g.json() as CurveD); break; }
        await new Promise((ok) => setTimeout(ok, 2000));
      }
    } finally { setBusy(false); }
  };
  const want = `${JSON.stringify(scope)}|${cam}|${axis}`, asked = useRef('');
  useEffect(() => { if (auto && asked.current !== want) { asked.current = want; setC(null); void go(); } }, [auto, want]); // eslint-disable-line react-hooks/exhaustive-deps
  const W = 380, H = 196, L = 40, R = 56, B = 24, T = 26; // (S8-3 W-f: room above the top tick for the '가정' line)
  const pts = c?.points ?? [];
  const xs = pts.map((p) => p.target), hi = xs.reduce((m, v) => Math.max(m, v), 0.001), lo0 = xs.reduce((m, v) => Math.min(m, v), hi), lo = hi - lo0 < 1e-6 ? hi - 1 : lo0;
  const x = (v: number) => L + ((hi - v) / Math.max(1e-9, hi - lo)) * (W - L - R); // (left = now)
  const top = pts.flatMap((p) => [p.le_b ?? 0, p.le_c ?? 0]).reduce((m, v) => Math.max(m, v), 0.01);
  const step = top <= 0.1 ? 0.02 : top <= 0.4 ? 0.1 : 0.2, ymax = Math.ceil((top * 1.15) / step) * step; // (room above · even ticks)
  const y = (v: number) => H - B - (v / ymax) * (H - B - T);
  const ticks = Array.from({ length: Math.round(ymax / step) + 1 }, (_, i) => i * step);
  const line = (k: 'le_b' | 'le_c') => pts.filter((p) => p[k] != null).map((p, i) => `${i ? 'L' : 'M'}${x(p.target)} ${y(p[k]!)}`).join(' ');
  const last = pts[pts.length - 1], first = pts[0];
  const floor = c?.eq?.sigma_c ?? null, below = floor != null && target < floor;
  const flat = first && last && Math.abs((last.le_b ?? 0) - (first.le_b ?? 0)) < 0.02;
  return (
    <div data-testid="whatif-curve-box">
      <button type="button" className="core-btn t-body" data-testid="whatif-curve-go" disabled={busy} onClick={() => void go()}>{busy ? t('baro.wi.wait') : t('baro.wi.curveGo', { cam: `FP${cam + 1}`, ax: axis ? 'Y' : 'X' })}</button>
      {c && below && <div data-testid="whatif-curve-floor" className="small" style={{ marginTop: 6 }}>{t('baro.wi.floor', { want: target })}</div>}{/* (검토 S7-145 §2: a line above the picture — inside it met the 30 % tick) */}
      {c && new Set(pts.map((q) => q.target)).size < 2 && <div className="small muted" data-testid="whatif-curve-flat" style={{ marginTop: 8 }}>{t('baro.wi7.flat', { v: (c.eq.sigma_c ?? c.eq.sigma).toFixed(1) })}</div>}{/* (S8-3 W-f: a curve of one point — no axes, the reason) */}
      {c && new Set(pts.map((q) => q.target)).size >= 2 && <svg viewBox={`0 0 ${W} ${H}`} width="100%" data-testid="whatif-curve" data-n={c.n} role="img" aria-label={t('baro.wi.curveAria')} style={{ display: 'block', marginTop: 6 }}>
        <text x={0} y={11} fontSize={10} fill="var(--status-warn)">{t('baro.wi.label')}</text>
        {ticks.map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="currentColor" strokeOpacity={v ? 0.12 : 0.4} /><text x={L - 4} y={y(v) + 4} fontSize={10} textAnchor="end">{`${Math.round(v * 100)}%`}</text></g>)}
        <path d={line('le_b')} fill="none" stroke={gradeColor('B')} strokeWidth={2} /><path d={line('le_c')} fill="none" stroke={gradeColor('C')} strokeWidth={2} />
        {last && <><text x={x(last.target) + 4} y={y(last.le_b ?? 0) + 4} fontSize={10} fill={gradeColor('B')}>{t('baro.wi.leB')}</text><text x={x(last.target) + 4} y={y(last.le_c ?? 0) + 4} fontSize={10} fill={gradeColor('C')}>{t('baro.wi.leC')}</text></>}
        {pts.map((p) => <text key={p.target} x={x(p.target)} y={H - 8} fontSize={10} textAnchor="middle">{p.target.toFixed(1)}</text>)}
        {!below && target <= hi && target >= lo && <line data-testid="whatif-curve-target" x1={x(target)} x2={x(target)} y1={T} y2={H - B} stroke="currentColor" strokeDasharray="3 3" />}
        {onTarget && pts.length > 1 && !(floor != null && floor >= hi) && (() => { // (no room — the floor at or above now: no knob) // (판 7 ③: the knob — on the curve's span (clamped to its ends · not below the floor) · the C share at the target when on it — read off the curve's points, between two)
          const kx = Math.max(Math.max(lo, floor ?? lo), Math.min(hi, target)), onIt = !below && target <= hi && target >= lo;
          const ps = pts.filter((p) => p.le_c != null).sort((p, q) => q.target - p.target), j = ps.findIndex((p) => p.target <= target), a0 = ps[Math.max(0, j - 1)], a1 = ps[Math.max(0, j)];
          const fc = a0 && a1 ? (a0.target === a1.target ? a0.le_c! : a0.le_c! + ((a1.le_c! - a0.le_c!) * (a0.target - target)) / (a0.target - a1.target)) : null;
          return <g data-testid="whatif-curve-handle">
            {onIt && fc != null && <><circle cx={x(target)} cy={y(fc)} r={5} fill="#60a5fa" /><text x={x(target) + 8} y={y(fc) - 8} fontSize={10} fill="#60a5fa">{t('baro.wi.handleAt', { v: target.toFixed(1), p: pct(fc) })}</text></>}
            <rect x={x(kx) - 9} y={H - B - 8} width={18} height={14} rx={7} fill="#60a5fa" style={{ cursor: 'ew-resize' }}
              onPointerDown={(e) => { const svg = (e.currentTarget as SVGRectElement).ownerSVGElement; if (!svg) return; (e.currentTarget as SVGRectElement).setPointerCapture(e.pointerId);
                const move = (ev: PointerEvent) => { const r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) * (W / Math.max(1, r.width)), v = hi - ((px - L) / (W - L - R)) * (hi - lo); onTarget(Math.round(Math.max(Math.max(lo, floor ?? lo), Math.min(hi, v)) * 10) / 10); };
                const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
                window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); }} />
          </g>; })()}
      </svg>}
      {c && onTarget && <div className="small" data-testid="whatif-curve-handle-say" style={{ color: 'var(--text-2)' }}>{t('baro.wi.handleSay')}</div>}
      {c && new Set(pts.map((q) => q.target)).size >= 2 && <div className="muted" style={{ fontSize: 11 }}>{t('baro.wi.curveAxis')}{flat && first && last ? ` · ${t('baro.wi.flat', { a: pct(first.le_b), b: pct(last.le_b) })}` : ''}</div>}
    </div>);
}

/** P4 (걸음 0 §3-3 · §3-4): the between-bar result — the second line of the head (the bar size's spread X · Y now → assumed — the
 *  cutting step's candidate) and the linking rate's line (c — whether the flow goes on inside the bars: the grade barely moves when
 *  it does not). Same numbers as 영향 보기 ⑤ (flow.spread). */
function Between({ b }: { b: NonNullable<Answer['between']> }) {
  const f = (v: number | null | undefined) => (v == null ? '—' : v.toFixed(1));
  if (b.state !== 'ready') return <div className="small" data-testid="whatif-between" data-state={b.state} style={{ color: 'var(--text-2)' }}>{t('baro.wi.p4none', { why: b.why ?? '' })}</div>;
  const c = [b.c_x, b.c_y].filter((x): x is number => x != null), cm = c.length ? Math.max(c[0], c[c.length - 1]) : null;
  return (
    <div data-testid="whatif-between" data-state="ready" data-x0={b.x0 ?? ''} data-x1={b.x1 ?? ''} style={{ margin: '-4px 0 8px' }}>
      <div style={{ fontWeight: 600 }}>{t('baro.wi.p4line', { x0: f(b.x0), x1: f(b.x1), y0: f(b.y0), y1: f(b.y1) })}</div>
      <div className="small" data-testid="whatif-link" data-c={cm ?? ''} data-why={cm == null ? (b.c_x_why === 'scatter' || b.c_y_why === 'scatter' ? 'scatter' : 'few') : ''} title={t('baro.wi.linkTip')} style={{ color: 'var(--text-2)' }}>
        {cm == null ? t(b.c_x_why === 'scatter' || b.c_y_why === 'scatter' ? 'baro.wi.linkScatter' : 'baro.wi.linkNone') : cm < 0.3 ? t('baro.wi.linkLow', { c: cm.toFixed(2) }) : t('baro.wi.linkHigh', { c: cm.toFixed(2) })}</div>
    </div>);
}

/** rc8 판 7 ⑥: per roll the share of g-or-worse (the head's line) now (ring) → assumed (dot) — counted from the answer's own bars (grade0 · grade1);
 *  the rolls with the largest drop first. Counting only. */
function Dumbbell({ bars, g }: { bars: NonNullable<Answer['bars']>; /** the head's line — C, else B */ g: string }) {
  const by = new Map<string, { n: number; c0: number; c1: number }>();
  for (const b of bars) { const k = String(b.roll); const x = by.get(k) ?? { n: 0, c0: 0, c1: 0 }; x.n++; if (b.grade0 >= g) x.c0++; if (b.grade1 >= g) x.c1++; by.set(k, x); }
  const rows = [...by.entries()].map(([roll, x]) => ({ roll, a: x.c0 / x.n, b: x.c1 / x.n })).sort((p, q) => (q.a - q.b) - (p.a - p.b)).slice(0, 10);
  if (!rows.length) return <div className="small muted">{t('baro.wi7.p6none')}</div>;
  const W = 320, L = 92, R = 12, hi = Math.max(0.1, rows.reduce((m, r) => Math.max(m, r.a, r.b), 0)), X = (v: number) => L + 8 + (v / hi) * (W - L - 8 - R), H = 22 * rows.length + 22; // (S8-2 W-e: the names a fixed column · the dots from 8 px right of it)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 420 }} data-testid="wi7-dumbbell" role="img" aria-label={t('baro.wi7.p6', { g })}>
      {rows.map((r, i) => { const y = 14 + i * 22; return <g key={r.roll} data-testid="wi7-db-row" data-roll={r.roll}>
        <text x={L - 6} y={y + 4} fontSize={10} textAnchor="end" fill="currentColor">{r.roll.split('@')[0]}</text>
        <line x1={X(r.a)} x2={X(r.b)} y1={y} y2={y} stroke={PLATE_BL} strokeWidth={2} />
        <circle cx={X(r.a)} cy={y} r={5} fill="none" stroke="currentColor" strokeWidth={1.5} /><circle cx={X(r.b)} cy={y} r={5} fill={PLATE_BL} /></g>; })}
      <text x={L + 8} y={H - 2} fontSize={10} fill="currentColor" opacity={0.7}>0 %</text>
      <text x={W - R} y={H - 2} fontSize={10} fill="currentColor" opacity={0.7} textAnchor="end">{`${Math.round(hi * 100)} %`}</text>
    </svg>);
}
