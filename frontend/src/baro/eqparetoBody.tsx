// 7단계 차례 2 걸음 5 (PRECHECK_7 E): 손실 Pareto — which factors use the margin: one column per factor in order (the mean %p per
// bar — rc8 ② compare's rank of the same bars), the running share line on the right axis and the 80 % line. The data set
// whole at first; the explorer's pick narrows the bars counted.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useResult, type Question } from '../core/results';
import { DetailRows } from '../core/frame';
import { color, theme } from '../core/style/theme';
import { t } from '../core/terms';
import type { BodyProps } from '../core/windows/kind';
import { niceTicks } from '../views/timeline/rows';
import type { Analysis } from './server';

export type Pareto = { factors: { factor: string; name: string; mean_pp: number; share: number; cum: number }[]; n_bars: number; n_eq: number };
export const EQVIEW_PARETO: Analysis = { url: (q) => { const e = Array.isArray(q.cond?.eqs) ? (q.cond!.eqs as string[]).join(',') : ''; return `/eqview/pareto${e ? `?${new URLSearchParams({ eqs: e })}` : ''}`; } };
export function paretoQuestion(root: string, target: string, eqs: string[]): Question {
  return { what: 'eqview.pareto', root, target, cond: eqs.length ? { eqs } : {} };
}
/** The factors up to and including the one where the running share reaches 80 % (the 'vital few'). */
export const vitalFew = (p: Pareto) => { const i = p.factors.findIndex((x) => x.cum >= 80); return i < 0 ? p.factors.length : i + 1; };

export function EqparetoBody({ resolved, win, tip, view }: BodyProps) {
  const th = theme();
  const root = resolved.units[0]?.ref.root ?? '';
  const whole = resolved.units.every((u) => u.from.some((f) => f.kind === 'dataset'));
  const eqKey = whole ? '' : resolved.units.map((u) => u.ref.id).join(',');
  const q = useMemo(() => (root ? paretoQuestion(root, resolved.key, eqKey ? eqKey.split(',') : []) : null), [root, resolved.key, eqKey]);
  const r = useResult(win, q, 'sum');
  const d = (r.cell?.data ?? null) as Pareto | null;
  // (rc5 #3: the bar pressed is the window's view — the detail pane's '선택 항목' reads it)
  const picked = (view.get('eqpareto.picked') as string | null | undefined) ?? null;
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 400 });
  // (검토 S7-87d §3: the drawing's own cell is measured — not the body that scrolls: its bars changed what was measured, which
  //  changed the drawing, which brought them back — the flicker. No constants: the line and the note are outside the cell.)
  const cell = useRef<HTMLDivElement>(null);
  const hasCell = !!d && (d.factors ?? []).length > 0;
  useEffect(() => { const el = cell.current; if (!el) return; const ro = new ResizeObserver(() => setSize((o) => { const w = Math.max(360, Math.floor(el.clientWidth)), h = Math.max(240, Math.floor(el.clientHeight)); return o.w === w && o.h === h ? o : { w, h }; })); ro.observe(el); return () => ro.disconnect(); }, [hasCell]);
  const col = (n: string) => color(n, th);
  const f = d?.factors ?? [];
  const L = 52, R = 44, T = 14, B = 92, W = size.w, H = size.h, pw = W - L - R, ph = H - T - B;
  const top = Math.max(0.01, f.reduce((a, x) => Math.max(a, x.mean_pp), 0)) * 1.08;
  const yv = (v: number) => T + (1 - Math.max(0, v) / top) * ph, yc = (c: number) => T + (1 - c / 100) * ph;
  const bw = f.length ? pw / f.length : pw, few = d ? vitalFew(d) : 0;
  return (
    <div ref={box} className="small" data-testid="eqpareto-body" data-n={f.length} data-few={few} style={{ position: 'absolute', inset: 0, overflow: 'hidden', padding: 10, display: 'flex', flexDirection: 'column' }}>
      {!d ? <div className="muted">{t('baro.eqpareto.loading')}</div> : !f.length ? <div data-testid="eqpareto-none">{t('baro.eqpareto.none')}</div> : (<>
        <div data-testid="eqpareto-line" style={{ color: col('text-2'), marginBottom: 4 }}>
          {t('baro.eqpareto.line', { n: d.n_bars.toLocaleString(), e: d.n_eq, k: few, top: f.slice(0, few).map((x) => x.name).join(' · ') })}</div>
        <div ref={cell} data-testid="eqpareto-cell" style={{ flex: '1 1 0', minHeight: 0, overflow: 'auto' }}>
        <svg width={W} height={H} role="img" aria-label={t('baro.kind.eqpareto')} style={{ display: 'block' }}>
          {niceTicks(0, top, 5).map((v) => <g key={v}><line x1={L} x2={L + pw} y1={yv(v)} y2={yv(v)} stroke={col('stroke-1')} />
            <text x={L - 4} y={yv(v)} textAnchor="end" dominantBaseline="middle" fontSize={11} fill={col('text-3')}>{v}</text></g>)}
          <text x={L - 4} y={T - 4} textAnchor="end" fontSize={10} fill={col('text-3')}>%p</text>
          {[0, 50, 80, 100].map((c) => <text key={c} x={L + pw + 4} y={yc(c)} dominantBaseline="middle" fontSize={11} fill={c === 80 ? col('rank-5') : col('text-3')}>{c} %</text>)}
          <line data-testid="eqpareto-80" x1={L} x2={L + pw} y1={yc(80)} y2={yc(80)} stroke={col('rank-5')} strokeDasharray="5 3" />
          {f.map((x, i) => (
            <g key={x.factor} data-testid="eqpareto-bar" data-factor={x.factor} data-mean={x.mean_pp} data-picked={picked === x.factor ? 1 : 0} style={{ cursor: 'pointer' }}
              onClick={() => view.set('eqpareto.picked', picked === x.factor ? null : x.factor)}
              onMouseMove={(e) => tip([x.name, t('baro.eqpareto.tip', { v: x.mean_pp.toFixed(2), s: x.share.toFixed(0), c: x.cum.toFixed(0) })], e.clientX, e.clientY)} onMouseLeave={() => tip(null, 0, 0)}>
              <rect x={L + i * bw + bw * 0.15} y={yv(x.mean_pp)} width={bw * 0.7} height={Math.max(0, T + ph - yv(x.mean_pp))} fill={i < few ? col('accent') : col('stroke-3')} stroke={picked === x.factor ? col('text-1') : undefined} strokeWidth={2} />
              <text x={L + i * bw + bw / 2} y={T + ph + 8} fontSize={11} fill={col('text-2')} transform={`rotate(35 ${L + i * bw + bw / 2} ${T + ph + 8})`}>{x.name}</text>
            </g>))}
          <polyline data-testid="eqpareto-cum" points={f.map((x, i) => `${L + i * bw + bw / 2},${yc(x.cum)}`).join(' ')} fill="none" stroke={col('text-1')} strokeWidth={1.5} />
          {f.map((x, i) => <circle key={x.factor} cx={L + i * bw + bw / 2} cy={yc(x.cum)} r={3} fill={col('text-1')} />)}
        </svg>
        </div>
        <div style={{ color: col('text-3') }} data-testid="eqpareto-note">{t('baro.eqpareto.note')}</div>
      </>)}
    </div>
  );
}

/** rc5 #3 (S7_설비원인 §1 — 손실 Pareto 의 세 탭): the same question as the body (the store answers once). */
function usePareto(p: BodyProps): Pareto | null {
  const root = p.resolved.units[0]?.ref.root ?? '';
  const whole = p.resolved.units.every((u) => u.from.some((f) => f.kind === 'dataset'));
  const eqKey = whole ? '' : p.resolved.units.map((u) => u.ref.id).join(',');
  const q = useMemo(() => (root ? paretoQuestion(root, p.resolved.key, eqKey ? eqKey.split(',') : []) : null), [root, p.resolved.key, eqKey]);
  return (useResult(p.win, q, 'sum').cell?.data ?? null) as Pareto | null;
}
/** '선택 항목': the pressed factor — its place · mean %p · share · running share · inside the vital few or not. */
export function EqparetoPicked(p: BodyProps) {
  const d = usePareto(p);
  const k = (p.view.get('eqpareto.picked') as string | null | undefined) ?? null;
  if (!d) return null;
  const i = k ? d.factors.findIndex((x) => x.factor === k) : -1;
  if (i < 0) return <div className="t-body muted" style={{ padding: '0 12px' }} data-testid="eqpareto-picked" data-factor="">{t('baro.eqpareto.pickHint')}</div>;
  const x = d.factors[i], few = vitalFew(d);
  const rows: [string, string][] = [
    [t('baro.eqpareto.p.factor'), x.name], [t('baro.eqpareto.p.at'), `${i + 1} / ${d.factors.length}`],
    [t('baro.eqpareto.p.mean'), `${x.mean_pp.toFixed(2)} %p`], [t('baro.eqpareto.p.share'), `${x.share.toFixed(0)} % · ${t('baro.eqpareto.p.cum')} ${x.cum.toFixed(0)} %`],
    [t('baro.eqpareto.p.few'), i < few ? t('baro.eqpareto.p.in') : t('baro.eqpareto.p.out')],
  ];
  return <div data-testid="eqpareto-picked" data-factor={x.factor}><DetailRows rows={rows} /></div>;
}
/** '결과': the vital few (to 80 %) · the data. */
export function EqparetoResult(p: BodyProps) {
  const d = usePareto(p);
  if (!d) return null;
  const few = vitalFew(d);
  const rows: [string, string][] = [
    [t('baro.eqpareto.r.few', { k: few }), d.factors.slice(0, few).map((x) => `${x.name} ${x.share.toFixed(0)} %`).join(' · ') || '—'],
    [t('baro.relation.r.data'), t('baro.eqpareto.r.data', { n: d.n_bars.toLocaleString(), e: d.n_eq, f: d.factors.length })],
  ];
  return <div data-testid="eqpareto-result" data-few={few} data-n={d.factors.length}><DetailRows rows={rows} /></div>;
}
