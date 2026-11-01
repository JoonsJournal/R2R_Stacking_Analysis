// ② roll view: layer × bar heatmap and in-roll pooled trend (bottom tabs), kept from the ribbon view.
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis,
} from 'recharts';
import { api, type PooledWindow } from '../../api';
import { useAsync } from '../../hooks';
import { colorValues } from '../../lib/colors';
import { fmt } from '../../lib/format';
import { POOLED_FOR } from './matrixUtil';



const HEAT_PARAMS: [string, string][] = [['tx', 't_x (MD)'], ['ty', 't_y (CD)'], ['t', '|t|'], ['s', '배율 s̄'], ['theta', '회전 θ'], ['residual', '잔차']];

export function HeatmapPanel({ eq, product, uids, epochUids }: { eq: string; product: string; uids: Set<string>; epochUids: string[] }) {
  const [param, setParam] = useState('tx');
  const [hm] = useAsync(() => api.heatmap(eq, param, product), [eq, param, product]);
  const filter = (j: number) => !!hm && uids.has(hm.uids[j]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const view = useMemo(() => {
    if (!hm) return null;
    const cols = hm.bar_ids.map((b, j) => [b, j] as const).filter(([, j]) => filter(j));
    const diverging = !['t', 'residual'].includes(param);
    let vmax = 0;
    for (const row of hm.values) for (const [, j] of cols) { const v = row[j]; if (v != null) vmax = Math.max(vmax, Math.abs(v)); }
    return { cols, diverging, vmax: vmax || 1 };
  }, [hm, uids, param]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const c = canvas.current;
    if (!c || !hm || !view) return;
    const rows = view.cols.length, cols = hm.layer_bins.length;
    c.width = cols; c.height = rows;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(cols, rows);
    const spec = { diverging: view.diverging, vmax: view.vmax } as ReturnType<typeof colorValues>;
    view.cols.forEach(([, j], r) => {
      for (let i = 0; i < cols; i++) {
        const v = hm.values[i][j];
        const o = (r * cols + i) * 4;
        if (v == null) { img.data.set([238, 240, 243, 255], o); continue; }
        const t = Math.max(-1, Math.min(1, v / view.vmax));
        const rgb = spec.diverging
          ? (t < 0 ? lerp([230, 232, 236], [31, 95, 191], -t) : lerp([230, 232, 236], [194, 94, 0], t))
          : lerp([230, 232, 236], [194, 94, 0], Math.abs(t));
        img.data.set([...rgb, 255], o);
      }
    });
    ctx.putImageData(img, 0, 0);
  }, [hm, view]);

  return (
    <div className="panel">
      <div className="row">
        <span className="panel-title">층 × bar 히트맵</span>
        <select className="select sm" value={param} onChange={(e) => setParam(e.target.value)} style={{ marginLeft: 'auto' }}>
          {HEAT_PARAMS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      <span className="panel-sub">행 = bar (위 = 롤 시작), 열 = 층 구간({hm ? hm.layer_bins[1] - hm.layer_bins[0] : 20}층 평균) · 보라 선 = epoch 경계 · {hover ?? '셀에 마우스를 올리면 값 표시'}</span>
      {hm && view && (
        <div style={{ position: 'relative' }}>
          <canvas ref={canvas} style={{ width: '100%', height: 260, imageRendering: 'pixelated', borderRadius: 4, display: 'block' }}
            onMouseMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const i = Math.floor(((e.clientX - r.left) / r.width) * hm.layer_bins.length);
              const row = Math.floor(((e.clientY - r.top) / r.height) * view.cols.length);
              const col = view.cols[row];
              if (!col || i < 0 || i >= hm.layer_bins.length) return;
              setHover(`${hm.labels[col[1]]} · 층 ${hm.layer_bins[i]}~ : ${fmt(hm.values[i][col[1]], 2)} ${hm.unit}`);
            }}
            onMouseLeave={() => setHover(null)} />
          {epochUids.map((u) => {
            const row = view.cols.findIndex(([, j]) => hm.uids[j] === u);
            return row >= 0 ? <div key={u} style={{ position: 'absolute', left: 0, right: 0, top: `${(row / view.cols.length) * 100}%`, borderTop: '2px dashed var(--epoch)', pointerEvents: 'none' }} /> : null;
          })}
          <div className="row small muted" style={{ justifyContent: 'space-between' }}>
            <span>1층</span>
            <span>색 범위 ±{fmt(view.vmax, 1)} {hm.unit}{view.diverging ? ' (파랑 − / 주황 +)' : ''}</span>
            <span>{hm.layer_bins[hm.layer_bins.length - 1] + (hm.layer_bins[1] - hm.layer_bins[0]) - 1}층</span>
          </div>
        </div>
      )}
    </div>
  );
}

function lerp(a: number[], b: number[], t: number): number[] {
  return a.map((x, i) => Math.round(x + (b[i] - x) * t));
}

const POOLED_LABEL: Record<string, string> = { scale_profile: 'Scale-profile (호리병 −/배럴 +)', tilt: 'Tilt (평균 형상)', bow: 'Bow (평균 형상)', twist: 'Twist' };

export function PooledPanel({ eq, product, metric, first, last, epochs, rollStarts, label }: {
  eq: string; product: string; metric: string; first: number; last: number; epochs: number[]; rollStarts: number[];
  label: (i: number) => string;
}) {
  const [pm, setPm] = useState(POOLED_FOR[metric] ?? 'scale_profile');
  const [k, setK] = useState(10);
  useEffect(() => { if (POOLED_FOR[metric]) setPm(POOLED_FOR[metric]); }, [metric]);
  const [pooled] = useAsync(() => api.pooled(eq, pm, k, product), [eq, pm, k, product]);
  const wins = (pooled?.windows ?? []).filter((w) => w.center >= first && w.center <= last);
  const segs = [...new Set(wins.map((w) => `${w.epoch_id}|${w.roll_id}`))];
  const data = wins.map((w) => ({
    x: w.center, v: w.value, tier: w.tier,
    [`v_${w.epoch_id}|${w.roll_id}`]: w.value,
    [`ci_${w.epoch_id}|${w.roll_id}`]: [w.ci95_lo, w.ci95_hi] as [number, number], label: `${label(w.index_from)} – ${label(w.index_to)} (n=${w.n_bars}) · t=${w.t.toFixed(1)}`,
  }));
  const nConf = wins.filter((w) => w.tier === 'confirmed').length;
  const best = wins.reduce<PooledWindow | null>((b, w) => (!b || Math.abs(w.t) > Math.abs(b.t) ? w : b), null);
  return (
    <section className="panel" aria-label="풀링 프로파일 추세">
      <div className="row">
        <span className="panel-title">풀링 프로파일 추세 · 연속 {k}개 bar 이동창</span>
        <span className="panel-sub">같은 품번·epoch·롤 안의 bar 층 프로파일을 평균(NG·층수 불일치 제외)해 단일 bar 검출 한계(~44 ppm) 아래의 경향을 본다 · 띠 = 95% CI (HAC) · ● 확정 |t|&gt;3 · ○ 약한 신호</span>
        <div className="row" style={{ marginLeft: 'auto' }}>
          <select className="select sm" value={pm} onChange={(e) => setPm(e.target.value)} aria-label="풀링 지수">
            {Object.entries(POOLED_LABEL).map(([key, l]) => <option key={key} value={key}>{l}</option>)}
          </select>
          <label className="small muted" htmlFor="pk">k</label>
          <select id="pk" className="select sm" value={k} onChange={(e) => setK(Number(e.target.value))}>
            {[5, 10, 15, 20].map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </div>
      </div>
      <div className="row small">
        <span className="chip">확정 창 {nConf}/{wins.length}</span>
        {best && <span className="chip">최대 |t|: {label(best.index_from)}–{label(best.index_to)} → {fmt(best.value, 1)} {pooled?.unit} (95% CI {fmt(best.ci95_lo, 1)}…{fmt(best.ci95_hi, 1)}, t={fmt(best.t, 1)})</span>}
      </div>
      <div style={{ height: 200 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -4 }}>
            <CartesianGrid stroke="#EEF0F3" />
            <XAxis dataKey="x" type="number" domain={[first, last]} tick={{ fontSize: 10 }} allowDecimals={false} label={{ value: '창 중심 (적층 순서)', fontSize: 10, position: 'insideBottomRight', dy: 8 }} />
            <YAxis tick={{ fontSize: 10 }} width={48} label={{ value: pooled?.unit ?? '', angle: -90, position: 'insideLeft', fontSize: 10, dx: 12 }} />
            <Tooltip formatter={(v) => (Array.isArray(v) ? v.map((x) => fmt(Number(x), 1)).join(' … ') : fmt(Number(v), 1))}
              labelFormatter={(_, p) => (p?.[0]?.payload?.label as string) ?? ''} />
            <ReferenceLine y={0} stroke="#9AA3AF" />
            {rollStarts.map((b) => <ReferenceLine key={`r${b}`} x={b - 0.5} stroke="#9AA3AF" />)}
            {epochs.map((b) => <ReferenceLine key={`e${b}`} x={b - 0.5} stroke="var(--epoch)" strokeWidth={2} strokeDasharray="3 3" />)}
            {segs.map((sg) => <Area key={`ci${sg}`} dataKey={`ci_${sg}`} stroke="none" fill="#2E7D32" fillOpacity={0.15} isAnimationActive={false} connectNulls={false} />)}
            {segs.map((sg) => <Line key={sg} dataKey={`v_${sg}`} stroke="#2E7D32" strokeWidth={2} dot={false} isAnimationActive={false} connectNulls={false} />)}
            <Scatter dataKey="v" isAnimationActive={false}>
              {data.map((d, i) => (
                <Cell key={i} fill={d.tier === 'confirmed' ? '#1B5E20' : '#FFFFFF'} stroke={d.tier === 'none' ? '#C8CDD3' : '#1B5E20'} r={3} />
              ))}
            </Scatter>
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
