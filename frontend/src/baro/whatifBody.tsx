// 만약 보기 걸음 3 (S7_rc6_걸음0_만약보기 §4): the window — the assumptions (M2 camera shake → a target σ · M4 the Datum again ·
// P1 the meander → a target µm · P2 factors by how much) · computed on [계산] only (a long job — U-166 ④) · ① the head's numbers
// and the assumption's line · ② the grade flow (lines — thickness = bars · up blue · down orange · same faint) · ③ the 4 × 4
// table (now × assumed) · ④ the target curve (M2: seven targets from now down to the floor). Every picture says
// '가정 — 실제 판정이 아님'. Read only — the stored grades never change.
import { useMemo, useState } from 'react';
import type { Analysis } from './server';
import { useResult, type Question } from '../core/results';
import { t } from '../core/terms';
import type { BodyProps } from '../core/windows/kind';

const GR = ['A', 'B', 'C', 'D'] as const;
type Step = { kind: 'M2'; cam: number; axis: number; target: number } | { kind: 'M4' } | { kind: 'P1'; target: number } | { kind: 'P2'; factors: string[]; keep: number };
type Answer = { key: string; label: string; n: number; flow: Record<string, Record<string, number>>; le_b: [number | null, number | null]; le_c: [number | null, number | null];
  up: number; down: number; same: number; left: Record<string, number>; bars?: { uid: string; roll: string; grade0: string; grade1: string }[] };
const FACTORS = ['f_tilt', 'f_bow', 'f_zigzag', 'f_scale_drift', 'f_scale_profile', 'f_twist', 'f_envelope', 'f_scale_jitter', 'f_rotation_jitter', 'f_residual'];

const qs = (o: Record<string, unknown>) => new URLSearchParams(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, JSON.stringify(v)]))).toString();
/** The registered analysis: prepare = start the run (or find its file) · url = its answer (the key reckoned on the server). */
export const ASSUME_RUN: Analysis = {
  url: (q) => `/assume/answer?${qs({ scope: q.cond?.scope ?? {}, scenario: q.cond?.scenario ?? {} })}`,
  prepare: (q) => `/assume/prepare?${qs({ scope: q.cond?.scope ?? {}, scenario: q.cond?.scenario ?? {} })}`,
};

const pct = (v: number | null | undefined) => (v == null ? '—' : `${(v * 100).toFixed(1)} %`);
const stepWord = (s: Step) => (s.kind === 'M2' ? t('baro.wi.m2', { cam: `FP${s.cam + 1}`, ax: s.axis ? 'Y' : 'X', v: s.target })
  : s.kind === 'M4' ? t('baro.wi.m4') : s.kind === 'P1' ? t('baro.wi.p1', { v: s.target }) : t('baro.wi.p2', { n: s.factors.length, k: Math.round(s.keep * 100) }));

export function WhatifBody({ resolved, win, pick, opt, setOpt }: BodyProps) {
  const rolls = resolved.units.filter((u) => u.ref.kind === 'roll').map((u) => u.ref.id);
  const root = resolved.units[0]?.ref.root ?? null;
  const [eq, product] = (rolls[0] ?? '').split('|');
  const scope = useMemo(() => ({ eq, product, rolls: rolls.map((r) => r.split('|').slice(2).join('|')) }), [eq, product, rolls.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const [steps, setSteps0] = useState<Step[]>(() => { try { return JSON.parse(String(opt.steps || '[]')) as Step[]; } catch { return []; } }); // (kept with the window)
  const setSteps = (f: (xs: Step[]) => Step[]) => setSteps0((xs) => { const v = f(xs); setOpt('steps', JSON.stringify(v)); return v; });
  const [asked, setAsked] = useState<{ scope: typeof scope; steps: Step[] } | null>(null);
  const q = useMemo<Question | null>(() => (root && asked ? { what: 'assume.run', root, target: resolved.key, cond: { scope: asked.scope, scenario: { steps: asked.steps } } } : null), [root, asked, resolved.key]);
  const r = useResult(win, q, 'sum');
  const d = (r.cell?.data ?? null) as Answer | null;
  const has = (k: Step['kind']) => steps.some((s) => s.kind === k);
  const put = (s: Step) => setSteps((xs) => [...xs.filter((x) => x.kind !== s.kind), s]);
  const drop = (k: Step['kind']) => setSteps((xs) => xs.filter((x) => x.kind !== k));
  const m2 = steps.find((s) => s.kind === 'M2') as Extract<Step, { kind: 'M2' }> | undefined;
  const p1 = steps.find((s) => s.kind === 'P1') as Extract<Step, { kind: 'P1' }> | undefined;
  const p2 = steps.find((s) => s.kind === 'P2') as Extract<Step, { kind: 'P2' }> | undefined;
  if (!eq) return <div className="small muted" data-testid="whatif-body" style={{ padding: 12 }}>{t('baro.wi.pick')}</div>;
  return (
    <div className="small" data-testid="whatif-body" data-key={d?.key ?? ''} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 10 }}>
      <div data-testid="whatif-label" style={{ fontWeight: 700, color: 'var(--status-warn)', marginBottom: 6 }}>{t('baro.wi.label')}</div>
      <div data-testid="whatif-steps" style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '4px 10px', alignItems: 'center', marginBottom: 8 }}>
        <label><input type="checkbox" data-testid="wi-m2" checked={has('M2')} onChange={(e) => (e.target.checked ? put({ kind: 'M2', cam: 0, axis: 0, target: 1 }) : drop('M2'))} /> {t('baro.wi.m2h')}</label>
        <span>{m2 && <>
          <select data-testid="wi-m2-cam" value={m2.cam} onChange={(e) => put({ ...m2, cam: Number(e.target.value) })}>{[0, 1, 2, 3].map((c) => <option key={c} value={c}>FP{c + 1}</option>)}</select>
          <select data-testid="wi-m2-axis" value={m2.axis} onChange={(e) => put({ ...m2, axis: Number(e.target.value) })}><option value={0}>X</option><option value={1}>Y</option></select>
          {' '}{t('baro.wi.target')} <input type="number" step="0.1" min="0" data-testid="wi-m2-target" value={m2.target} style={{ width: 70 }} onChange={(e) => put({ ...m2, target: Number(e.target.value) })} /> µm</>}</span>
        <label><input type="checkbox" data-testid="wi-m4" checked={has('M4')} onChange={(e) => (e.target.checked ? put({ kind: 'M4' }) : drop('M4'))} /> {t('baro.wi.m4h')}</label><span />
        <label><input type="checkbox" data-testid="wi-p1" checked={has('P1')} onChange={(e) => (e.target.checked ? put({ kind: 'P1', target: 0 }) : drop('P1'))} /> {t('baro.wi.p1h')}</label>
        <span>{p1 && <>{t('baro.wi.target')} ± <input type="number" step="0.5" min="0" data-testid="wi-p1-target" value={p1.target} style={{ width: 70 }} onChange={(e) => put({ ...p1, target: Number(e.target.value) })} /> µm</>}</span>
        <label><input type="checkbox" data-testid="wi-p2" checked={has('P2')} onChange={(e) => (e.target.checked ? put({ kind: 'P2', factors: ['f_tilt'], keep: 0 }) : drop('P2'))} /> {t('baro.wi.p2h')}</label>
        <span>{p2 && <>
          <select multiple data-testid="wi-p2-factors" value={p2.factors} size={3} onChange={(e) => put({ ...p2, factors: [...e.target.selectedOptions].map((o) => o.value) })}>{FACTORS.map((f) => <option key={f} value={f}>{f.slice(2)}</option>)}</select>
          {' '}{t('baro.wi.keep')} <input type="number" min="0" max="100" step="10" data-testid="wi-p2-keep" value={Math.round(p2.keep * 100)} style={{ width: 60 }} onChange={(e) => put({ ...p2, keep: Number(e.target.value) / 100 })} /> %</>}</span>
      </div>
      <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 8 }}>
        <button type="button" className="core-btn t-body" data-testid="whatif-go" disabled={!steps.length} onClick={() => setAsked({ scope, steps: [...steps] })}>{t('baro.wi.go')}</button>
        <span className="muted">{steps.map(stepWord).join(' · ') || t('baro.wi.none')}</span>
      </div>
      {asked && !d && <div className="muted" data-testid="whatif-wait">{r.cell?.state === 'failed' ? (r.cell.why ?? '') : t('baro.wi.wait')}</div>}
      {d && <Result d={d} onPick={(from, to) => { const us = (d.bars ?? []).filter((b) => b.grade0 === from && b.grade1 === to).map((b) => b.uid); if (!root) return; // (②③ → those bars are the pick — §6 나)
        us.slice(0, 200).forEach((u, i) => pick({ root, kind: 'bar', id: u }, i ? { ctrl: true } : {})); }} />}
      {m2 && <Curve scope={scope} cam={m2.cam} axis={m2.axis} root={root} />}
    </div>);
}

function Result({ d, onPick }: { d: Answer; onPick: (from: string, to: string) => void }) {
  const left = Object.values(d.left ?? {}).reduce((a, b) => a + b, 0);
  const dc = d.le_c[0] != null && d.le_c[1] != null ? (d.le_c[1]! - d.le_c[0]!) * 100 : null;
  return (<>
    <div data-testid="whatif-head" data-up={d.up} data-down={d.down} data-same={d.same} data-left={left} style={{ fontSize: 14, fontWeight: 600, margin: '4px 0 8px' }}>
      {t('baro.wi.head', { c0: pct(d.le_c[0]), c1: pct(d.le_c[1]), dc: dc == null ? '—' : `${dc >= 0 ? '+' : ''}${dc.toFixed(1)}`, up: d.up, down: d.down, same: d.same, left })}
    </div>
    <div className="row" style={{ gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>
      <Flow flow={d.flow} onPick={onPick} />
      <table className="core-table t-body" data-testid="whatif-table" style={{ borderCollapse: 'collapse' }}>
        <thead><tr><th>{t('baro.wi.nowAs')}</th>{GR.map((g) => <th key={g}>{g}</th>)}</tr></thead>
        <tbody>{GR.map((a) => <tr key={a}><th>{a}</th>{GR.map((b) => { const n = d.flow?.[a]?.[b] ?? 0; const up = b < a, down = b > a;
          return <td key={b} data-testid="whatif-cell" data-nav-skip="" data-from={a} data-to={b} data-n={n} onClick={() => n && onPick(a, b)} style={{ cursor: n ? 'pointer' : undefined, textAlign: 'right', padding: '2px 8px', background: n ? (up ? 'rgba(25,118,210,0.18)' : down ? 'rgba(239,108,0,0.2)' : 'rgba(154,160,166,0.15)') : undefined }}
            title={up ? t('baro.wi.upTip') : down ? t('baro.wi.downTip') : ''}>{n || ''}</td>; })}</tr>)}</tbody>
      </table>
    </div>
    <div className="muted" style={{ marginTop: 6 }}>{t('baro.wi.legend')}</div>
  </>);
}

/** ② the grade flow — now (left) → assumed (right); a line's thickness = its bars (the label on every picture). */
function Flow({ flow, onPick }: { flow: Answer['flow']; onPick: (from: string, to: string) => void }) {
  const W = 260, H = 200, top = 18, row = (H - top - 10) / 4;
  const max = GR.flatMap((a) => GR.map((b) => flow?.[a]?.[b] ?? 0)).reduce((m, v) => Math.max(m, v), 1);
  return (
    <svg width={W} height={H} data-testid="whatif-flow" role="img" aria-label={t('baro.wi.flowAria')}>
      <text x={0} y={11} fontSize={10} fill="var(--status-warn)">{t('baro.wi.label')}</text>
      {GR.map((g, i) => <g key={g}><text x={4} y={top + row * i + row / 2 + 4} fontSize={12}>{g}</text><text x={W - 14} y={top + row * i + row / 2 + 4} fontSize={12}>{g}</text></g>)}
      {GR.flatMap((a, i) => GR.map((b, j) => { const n = flow?.[a]?.[b] ?? 0; if (!n) return null;
        const y0 = top + row * i + row / 2, y1 = top + row * j + row / 2, col = j < i ? '#1976D2' : j > i ? '#EF6C00' : 'rgba(154,160,166,0.6)';
        return <path key={a + b} data-testid="whatif-flowline" data-nav-skip="" style={{ cursor: 'pointer' }} onClick={() => onPick(a, b)} data-from={a} data-to={b} data-n={n} d={`M20 ${y0} C ${W / 2} ${y0}, ${W / 2} ${y1}, ${W - 20} ${y1}`} fill="none" stroke={col} strokeWidth={Math.max(1, (n / max) * 18)} opacity={0.85}><title>{`${a} → ${b}: ${n}`}</title></path>; }))}
    </svg>);
}

type CurveD = { n: number; now: { le_b: number | null; le_c: number | null }; points: { target: number; le_b: number | null; le_c: number | null }[]; eq: { sigma: number; sigma_c: number | null } };

/** ④ the target curve (M2) — seven targets from now down to the floor: the B- and C-or-worse shares (a job · its file kept). */
function Curve({ scope, cam, axis, root }: { scope: Record<string, unknown>; cam: number; axis: number; root: string | null }) {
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
  const W = 360, H = 170, L = 40, B = 24;
  const pts = c?.points ?? [];
  const xs = pts.map((p) => p.target), hi = xs.reduce((m, v) => Math.max(m, v), 0.001), lo0 = xs.reduce((m, v) => Math.min(m, v), hi), lo = hi - lo0 < 1e-6 ? hi - 1 : lo0; // (the targets' own span — from 0 they sat in a heap)
  const x = (v: number) => L + ((hi - v) / Math.max(1e-9, hi - lo)) * (W - L - 10); // (left = now)
  const ymax = pts.flatMap((p) => [p.le_b ?? 0, p.le_c ?? 0]).reduce((m, v) => Math.max(m, v), 0.01);
  const y = (v: number) => H - B - (v / ymax) * (H - B - 18);
  const line = (k: 'le_b' | 'le_c') => pts.filter((p) => p[k] != null).map((p, i) => `${i ? 'L' : 'M'}${x(p.target)} ${y(p[k]!)}`).join(' ');
  return (
    <div style={{ marginTop: 10 }} data-testid="whatif-curve-box">
      <button type="button" className="core-btn t-body" data-testid="whatif-curve-go" disabled={busy} onClick={() => void go()}>{busy ? t('baro.wi.wait') : t('baro.wi.curveGo', { cam: `FP${cam + 1}`, ax: axis ? 'Y' : 'X' })}</button>
      {c && <svg width={W} height={H} data-testid="whatif-curve" data-n={c.n} role="img" aria-label={t('baro.wi.curveAria')} style={{ display: 'block', marginTop: 6 }}>
        <text x={0} y={11} fontSize={10} fill="var(--status-warn)">{t('baro.wi.label')}</text>
        <line x1={L} x2={W - 10} y1={H - B} y2={H - B} stroke="currentColor" strokeOpacity={0.4} />
        <path d={line('le_b')} fill="none" stroke="#F9A825" strokeWidth={2} /><path d={line('le_c')} fill="none" stroke="#C62828" strokeWidth={2} />
        {pts.map((p) => <g key={p.target}><circle cx={x(p.target)} cy={y(p.le_c ?? 0)} r={3} fill="#C62828" /><text x={x(p.target)} y={H - 8} fontSize={10} textAnchor="middle">{p.target.toFixed(1)}</text></g>)}
        <text x={L - 4} y={y(ymax) + 4} fontSize={10} textAnchor="end">{`${(ymax * 100).toFixed(0)}%`}</text><text x={L - 4} y={H - B + 4} fontSize={10} textAnchor="end">0%</text>
      </svg>}
      {c && <div className="muted" style={{ fontSize: 11 }}>{t('baro.wi.curveLegend')}</div>}
    </div>);
}
