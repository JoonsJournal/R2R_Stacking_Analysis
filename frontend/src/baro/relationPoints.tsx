// 7단계 차례 6 걸음 3 (S7_차례6_걸음0_관계보기 §5 '화면' · rc5): 관계 보기의 점 그림 — one pair (the row pressed): 전체 (every roll's
// x · y) and 같은 설비 × 모델 안 (each value with its cell's middle taken off — cells of 3 rolls or more), the medians of y in five
// bins of x as a line, the row's state and ρ as the table says them (the table's q — never counted again). A phenomenon (0 / 1):
// the two groups' quartiles instead. Drawn in SVG — nothing reckoned here (backend eqview/relation.scatter).
import { useMemo } from 'react';
import { useResult, type Question } from '../core/results';
import { color, theme } from '../core/style/theme';
import { t } from '../core/terms';
import { fmt } from '../lib/format';
import { useCardZoom } from '../lib/cardZoom';
import { BG_MIN, DensityGround, sparse } from '../lib/density';
import type { RelRow } from './relationBody';
import type { Analysis } from './server';

export type RelPoints = { x: string; y: string; row: RelRow; n: number; points: { roll: string; cell: string; x: number; y: number; wx: number | null; wy: number | null }[];
  bins?: { x: number; y: number; n: number }[]; groups?: Record<'0' | '1', [number, number, number] | null> };
const enc = (o: Record<string, string>) => new URLSearchParams(Object.entries(o).filter(([, v]) => v)).toString();
export const EQVIEW_RELPOINTS: Analysis = { url: (q) => `/eqview/relation/points?${enc({ x: String(q.cond?.x ?? ''), y: String(q.cond?.y ?? ''), eqs: Array.isArray(q.cond?.eqs) ? (q.cond!.eqs as string[]).join(',') : '' })}` };

/** A plot's scale (pure): 20 points or more — the 2nd ~ 98th percentile (S7-54: 1 ~ 99 kept three far rolls of ~300 and squashed
 *  the rest; the far ones are drawn hollow at the edge and counted) · fewer — the whole range · a little room either way. */
export function span(vs: number[]): [number, number] {
  const a = vs.filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return [0, 1];
  const at = (q: number) => a[Math.min(a.length - 1, Math.max(0, Math.round(q * (a.length - 1))))];
  const lo = a.length >= 20 ? at(0.02) : a[0], hi = a.length >= 20 ? at(0.98) : a[a.length - 1];
  const pad = (hi - lo || Math.abs(hi) || 1) * 0.06;
  return [lo - pad, hi + pad];
}

function Plot({ pts, title, xName, yName, line, col }: { pts: [number, number][]; title: string; xName: string; yName: string; line?: [number, number][]; col: (n: string) => string }) {
  const W = 360, H = 240, L = 46, B = 30, R = 26; // (R: the last number across fits — 검토 S7-120 §3)
  const sx = span(pts.map((p) => p[0])), sy = span(pts.map((p) => p[1]));
  const z = useCardZoom({ full: sx, plotX: L, plotW: W - L - R, valueW: L, name: 'relpoints' }); // (U-185: x across · Shift + wheel on the y axis · Home)
  const zoomed = z.zoomed;
  const [x0, x1] = [z.a, z.b], [y0, y1] = z.zoomV(sy[0], sy[1]);
  const X = (v: number) => L + ((v - x0) / (x1 - x0)) * (W - L - R), Y = (v: number) => H - B - ((v - y0) / (y1 - y0)) * (H - B - 8);
  // (밀도 걸음 2 · 자리 3: over 300 visible points the ground says where they crowd — only the points in sparse cells are drawn on it)
  const inView = pts.filter((p) => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1).length, ground = inView > BG_MIN;
  const lone = ground ? sparse(pts, x0, x1, y0, y1) : null;
  return (
    <div ref={z.ref} style={{ width: W }} data-testid="relation-plot-box" data-range={z.rangeAttr}>
    <svg width={W} height={H} role="img" aria-label={title} data-testid="relation-plot" data-n={pts.length} data-ground={ground ? 1 : 0}>
      <defs><clipPath id="relpoints-clip"><rect x={L} y={8} width={W - L - R} height={H - B - 8} /></clipPath></defs>
      <text x={L} y={10} fontSize={11} fill={col('text-2')}>{title} · 점 {pts.length}{(() => { const o = pts.filter((p) => p[0] < x0 || p[0] > x1 || p[1] < y0 || p[1] > y1).length; return !o ? '' : zoomed ? ` · 확대 · 범위 밖 ${o} 개` : ` · 바깥 ${o} 점은 가장자리(빈 원)`; /* (검토 S7-120 §1: zoomed — left out, not on the edge) */ })()}</text>
      <line x1={L} x2={W - R} y1={H - B} y2={H - B} stroke={col('stroke-3')} /><line x1={L} x2={L} y1={8} y2={H - B} stroke={col('stroke-3')} />
      {[x0, (x0 + x1) / 2, x1].map((v, i) => <text key={`x${i}`} x={X(v)} y={H - B + 14} fontSize={10} textAnchor="middle" fill={col('text-3')}>{fmt(v, 2)}</text>)}
      {[y0, (y0 + y1) / 2, y1].map((v, i) => <text key={`y${i}`} x={L - 4} y={Y(v) + 3} fontSize={10} textAnchor="end" fill={col('text-3')}>{fmt(v, 2)}</text>)}
      <text x={(L + W) / 2} y={H - 2} fontSize={10} textAnchor="middle" fill={col('text-2')}>{xName}</text>
      <text x={10} y={(H - B) / 2} fontSize={10} textAnchor="middle" fill={col('text-2')} transform={`rotate(-90 10 ${(H - B) / 2})`}>{yName}</text>
      {ground && <g clipPath="url(#relpoints-clip)"><DensityGround pts={pts} x0={x0} x1={x1} y0={y0} y1={y1} X={X} Y={Y} color={col('accent')} testid="relation-ground" /></g>}
      {pts.map((p, i) => { const out = p[0] < x0 || p[0] > x1 || p[1] < y0 || p[1] > y1, cx = X(Math.min(x1, Math.max(x0, p[0]))), cy = Y(Math.min(y1, Math.max(y0, p[1])));
        if (out && zoomed) return null;
        if (lone && !out && !lone[i]) return null; // (crowded: the ground says it) // (zoomed in: the points beyond are off the plot, not piled at its edge)
        return out ? <circle key={i} cx={cx} cy={cy} r={3} fill="none" stroke={col('text-3')} data-out="1" /> : <circle key={i} cx={cx} cy={cy} r={2.5} fill={col('accent')} fillOpacity={0.45} />; })}
      {line && line.length > 1 && <polyline data-testid="relation-bins" clipPath="url(#relpoints-clip)" points={line.map((p) => `${X(p[0])},${Y(p[1])}`).join(' ')} fill="none" stroke={col('text-1')} strokeWidth={2} />}
    </svg></div>);
}

export function RelationPoints({ win, root, target, eqs, y, x, xName, yName, onClose }: { win: string; root: string; target: string; eqs: string[]; y: string; x: string; xName: string; yName: string; onClose: () => void }) {
  const th = theme();
  const col = (n: string) => color(n, th);
  const q = useMemo<Question>(() => ({ what: 'eqview.relation.points', root, target, cond: { x, y, ...(eqs.length ? { eqs } : {}) } }), [root, target, x, y, eqs.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = useResult(`${win}~points`, q, 'sum');
  const d = (r.cell?.data ?? null) as RelPoints | null;
  const v = d?.row.views;
  return (
    <section data-testid="relation-points" data-x={x} style={{ border: `1px solid ${col('stroke-2')}`, borderRadius: 4, padding: 8, margin: '6px 0' }}>
      <div className="row" style={{ gap: 8, alignItems: 'baseline' }}>
        <b>{xName} × {yName}</b>
        {v && <span style={{ color: col('text-2') }}>{t('baro.relation.view.all')}: {t(`baro.relation.state.${v.all.state}`)}{v.all.rho != null ? ` · ρ ${fmt(v.all.rho, 2)}` : ''} · {t('baro.relation.view.within')}: {t(`baro.relation.state.${v.within.state}`)}{v.within.rho != null ? ` · ρ ${fmt(v.within.rho, 2)}` : ''}</span>}
        <button type="button" className="core-link small" style={{ marginLeft: 'auto' }} onClick={onClose} data-testid="relation-points-close">닫기</button>
      </div>
      {!d ? <div className="small muted">{t('baro.relation.loading')}</div> : d.groups ? (
        <div className="small" data-testid="relation-groups">{(['1', '0'] as const).map((g) => { const qd = d.groups![g]; return <div key={g}>{g === '1' ? '있음' : '없음'}: {qd ? `가운데 ${fmt(qd[1], 2)} (사분위 ${fmt(qd[0], 2)} ~ ${fmt(qd[2], 2)})` : '—'}</div>; })}</div>
      ) : (
        <div className="row" style={{ gap: 16, flexWrap: 'wrap' }}>
          <Plot col={col} title={t('baro.relation.view.all')} xName={xName} yName={yName} pts={d.points.map((p) => [p.x, p.y])} line={d.bins?.map((b) => [b.x, b.y])} />
          <Plot col={col} title={t('baro.relation.view.within')} xName={`${xName} − 칸 가운데`} yName={`${yName} − 칸 가운데`} pts={d.points.filter((p) => p.wx != null && p.wy != null).map((p) => [p.wx!, p.wy!])} />
        </div>)}
      <div className="small" style={{ color: col('text-3'), marginTop: 4 }}>{t('baro.relation.pointsNote')}</div>
    </section>);
}
