// 7단계 차례 2 걸음 5 (PRECHECK_7 E): 손실 Pareto — which factors use the margin: one column per factor in order (the mean %p per
// bar — rc8 ② compare's rank of the same bars), the running share line on the right axis and the 80 % line. The data set
// whole at first; the explorer's pick narrows the bars counted.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useResult, type Question } from '../core/results';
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

export function EqparetoBody({ resolved, win, tip }: BodyProps) {
  const th = theme();
  const root = resolved.units[0]?.ref.root ?? '';
  const whole = resolved.units.every((u) => u.from.some((f) => f.kind === 'dataset'));
  const eqKey = whole ? '' : resolved.units.map((u) => u.ref.id).join(',');
  const q = useMemo(() => (root ? paretoQuestion(root, resolved.key, eqKey ? eqKey.split(',') : []) : null), [root, resolved.key, eqKey]);
  const r = useResult(win, q, 'sum');
  const d = (r.cell?.data ?? null) as Pareto | null;
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 400 });
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setSize({ w: Math.max(360, el.clientWidth - 20), h: Math.max(240, el.clientHeight - 60) })); ro.observe(el); return () => ro.disconnect(); }, []);
  const col = (n: string) => color(n, th);
  const f = d?.factors ?? [];
  const L = 52, R = 44, T = 14, B = 92, W = size.w, H = size.h, pw = W - L - R, ph = H - T - B;
  const top = Math.max(0.01, f.reduce((a, x) => Math.max(a, x.mean_pp), 0)) * 1.08;
  const yv = (v: number) => T + (1 - Math.max(0, v) / top) * ph, yc = (c: number) => T + (1 - c / 100) * ph;
  const bw = f.length ? pw / f.length : pw, few = d ? vitalFew(d) : 0;
  return (
    <div ref={box} className="small" data-testid="eqpareto-body" data-n={f.length} data-few={few} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 10 }}>
      {!d ? <div className="muted">{t('baro.eqpareto.loading')}</div> : !f.length ? <div data-testid="eqpareto-none">{t('baro.eqpareto.none')}</div> : (<>
        <div data-testid="eqpareto-line" style={{ color: col('text-2'), marginBottom: 4 }}>
          {t('baro.eqpareto.line', { n: d.n_bars.toLocaleString(), e: d.n_eq, k: few, top: f.slice(0, few).map((x) => x.name).join(' · ') })}</div>
        <svg width={W} height={H} role="img" aria-label={t('baro.kind.eqpareto')}>
          {niceTicks(0, top, 5).map((v) => <g key={v}><line x1={L} x2={L + pw} y1={yv(v)} y2={yv(v)} stroke={col('stroke-1')} />
            <text x={L - 4} y={yv(v)} textAnchor="end" dominantBaseline="middle" fontSize={11} fill={col('text-3')}>{v}</text></g>)}
          <text x={L - 4} y={T - 4} textAnchor="end" fontSize={10} fill={col('text-3')}>%p</text>
          {[0, 50, 80, 100].map((c) => <text key={c} x={L + pw + 4} y={yc(c)} dominantBaseline="middle" fontSize={11} fill={c === 80 ? col('rank-5') : col('text-3')}>{c} %</text>)}
          <line data-testid="eqpareto-80" x1={L} x2={L + pw} y1={yc(80)} y2={yc(80)} stroke={col('rank-5')} strokeDasharray="5 3" />
          {f.map((x, i) => (
            <g key={x.factor} data-testid="eqpareto-bar" data-factor={x.factor} data-mean={x.mean_pp}
              onMouseMove={(e) => tip([x.name, t('baro.eqpareto.tip', { v: x.mean_pp.toFixed(2), s: x.share.toFixed(0), c: x.cum.toFixed(0) })], e.clientX, e.clientY)} onMouseLeave={() => tip(null, 0, 0)}>
              <rect x={L + i * bw + bw * 0.15} y={yv(x.mean_pp)} width={bw * 0.7} height={Math.max(0, T + ph - yv(x.mean_pp))} fill={i < few ? col('accent') : col('stroke-3')} />
              <text x={L + i * bw + bw / 2} y={T + ph + 8} fontSize={11} fill={col('text-2')} transform={`rotate(35 ${L + i * bw + bw / 2} ${T + ph + 8})`}>{x.name}</text>
            </g>))}
          <polyline data-testid="eqpareto-cum" points={f.map((x, i) => `${L + i * bw + bw / 2},${yc(x.cum)}`).join(' ')} fill="none" stroke={col('text-1')} strokeWidth={1.5} />
          {f.map((x, i) => <circle key={x.factor} cx={L + i * bw + bw / 2} cy={yc(x.cum)} r={3} fill={col('text-1')} />)}
        </svg>
        <div style={{ color: col('text-3') }} data-testid="eqpareto-note">{t('baro.eqpareto.note')}</div>
      </>)}
    </div>
  );
}
