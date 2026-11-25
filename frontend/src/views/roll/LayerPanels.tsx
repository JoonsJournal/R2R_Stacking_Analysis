// ③ roll view: in-roll pooled trend (bottom tab), kept from the ribbon view.
import { useEffect, useRef } from 'react';
import { useWinHost, useWinWords, useWinWordsNode } from '../../lib/winStore';
import { useSessionState } from '../../lib/viewState';
import {
  Area, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis,
} from 'recharts';
import { api, type Pooled, type PooledWindow } from '../../api';
import { useAsync } from '../../hooks';
import { fmt } from '../../lib/format';
import { POOLED_FOR } from './matrixUtil';

const POOLED_LABEL: Record<string, string> = { scale_profile: 'Scale-profile (호리병 −/배럴 +)', tilt: 'Tilt (평균 형상)', bow: 'Bow (평균 형상)', twist: 'Twist' };

export function PooledPanel({ eq, product, metric, first, last, epochs, rollStarts, label, given }: {
  eq: string; product: string; metric: string; first: number; last: number; epochs: number[]; rollStarts: number[];
  label: (i: number) => string;
  /** 5단계 차례 4 걸음 4 (a 2판 window): its index · k (the window's options) and the answer (the frame's store) — no selects,
   *  no question of its own. The old frame: none. */
  given?: { pm: string; k: number; pooled: Pooled | null };
}) {
  const [pm0, setPm] = useSessionState('roll', 'pooled.metric', POOLED_FOR[metric] ?? 'scale_profile'); // S2
  const [k0, setK] = useSessionState('roll', 'pooled.k', 10);
  const pm = given ? given.pm : pm0, k = given ? given.k : k0;
  const lastMetric = useRef(metric);  // a change of the ③ index (not the first draw: the kept choice stays)
  useEffect(() => {
    if (lastMetric.current === metric) return;
    lastMetric.current = metric;
    if (POOLED_FOR[metric]) setPm(POOLED_FOR[metric]);
  }, [metric, setPm]);
  const [asked] = useAsync(() => (given ? Promise.resolve(null) : api.pooled(eq, pm, k, product)), [eq, pm, k, product, !!given]);
  const pooled = given ? given.pooled : asked;
  const w = useWinWords(), wn = useWinWordsNode(); // (차례 4 걸음 13: the terms' words in a 2판 window — rc8's in the old frame)
  const host = useWinHost(), at = useRef({ x: 0, y: 0 }); // (차례 4 걸음 8: a 2판 window's frame tooltip — the old frame: Recharts' own box)
  const wins = (pooled?.windows ?? []).filter((w) => w.center >= first && w.center <= last);
  const segs = [...new Set(wins.map((w) => `${w.epoch_id}|${w.roll_id}`))];
  const data = wins.map((w) => ({
    x: w.center, v: w.value, tier: w.tier,
    [`v_${w.epoch_id}|${w.roll_id}`]: w.value,
    [`ci_${w.epoch_id}|${w.roll_id}`]: [w.ci95_lo, w.ci95_hi] as [number, number], label: `${label(w.index_from)} – ${label(w.index_to)} (n=${w.n_bars}) · t=${w.t == null ? '—' : w.t.toFixed(1)}`, // (RC7 B20: a window of too few bars has no t — the page went blank)
  }));
  const nConf = wins.filter((w) => w.tier === 'confirmed').length;
  const best = wins.reduce<PooledWindow | null>((b, w) => (w.t != null && (!b || Math.abs(w.t) > Math.abs(b.t ?? 0)) ? w : b), null);
  return (
    <section className="panel" aria-label={w('baro.pl.aria', {}, '풀링 프로파일 추세')}>
      <div className="row">
        <span className="panel-title">{wn('baro.pl.title', { k }, <>풀링 프로파일 추세 · 연속 {k}개 bar 이동창</>)}</span>
        <span className="panel-sub">{wn('baro.pl.sub', {}, <>같은 제품 모델·epoch·롤 안의 bar 층 프로파일을 평균(NG·층수 불일치 제외)해 단일 bar 검출 한계(Δ̄ ~0.4 µm) 아래의 경향을 본다 · 띠 = 95% CI (HAC) · ● 확정 t 값 &gt; 3 · ○ 약한 신호</>)}</span>
        {!given && <div className="row" style={{ marginLeft: 'auto' }}>
          <select className="select sm" value={pm} onChange={(e) => setPm(e.target.value)} aria-label="풀링 지수">
            {Object.entries(POOLED_LABEL).map(([key, l]) => <option key={key} value={key}>{l}</option>)}
          </select>
          <label className="small muted" htmlFor="pk">k</label>
          <select id="pk" className="select sm" value={k} onChange={(e) => setK(Number(e.target.value))}>
            {[5, 10, 15, 20].map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </div>}
      </div>
      <div className="row small">
        <span className="chip">{wn('baro.pl.conf', { a: nConf, b: wins.length }, <>확정 창 {nConf}/{wins.length}</>)}</span>
        {best && <span className="chip">{wn('baro.pl.best', { a: label(best.index_from), b: label(best.index_to), v: fmt(best.value, 1), u: pooled?.unit ?? '', lo: fmt(best.ci95_lo, 1), hi: fmt(best.ci95_hi, 1), t: fmt(best.t, 1) }, <>최대 t 값: {label(best.index_from)}–{label(best.index_to)} → {fmt(best.value, 1)} {pooled?.unit} (95% CI {fmt(best.ci95_lo, 1)}…{fmt(best.ci95_hi, 1)}, t={fmt(best.t, 1)})</>)}</span>}
      </div>
      <div style={{ height: 200 }} onPointerMove={host?.tip ? (e) => { at.current = { x: e.clientX, y: e.clientY }; } : undefined} onPointerLeave={host?.tip ? () => host.tip?.(null, 0, 0) : undefined}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -4 }}>
            <CartesianGrid stroke="#EEF0F3" />
            <XAxis dataKey="x" type="number" domain={[first, last]} tick={{ fontSize: 10 }} allowDecimals={false} label={{ value: w('baro.pl.axis', {}, '창 중심 (적층 순서)'), fontSize: 10, position: 'insideBottomRight', dy: 8 }} />
            <YAxis tick={{ fontSize: 10 }} width={48} label={{ value: pooled?.unit ?? '', angle: -90, position: 'insideLeft', fontSize: 10, dx: 12 }} />
            {host?.tip ? <Tooltip content={<PooledFrameTip tip={host.tip} at={at} unit={pooled?.unit ?? ''} />} />
              : <Tooltip formatter={(v) => (Array.isArray(v) ? v.map((x) => fmt(Number(x), 1)).join(' … ') : fmt(Number(v), 1))}
              labelFormatter={(_, p) => (p?.[0]?.payload?.label as string) ?? ''} />}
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

/** 차례 4 걸음 8: Recharts' tooltip content in a 2판 window — draws nothing; the window (its bars · n · t), its value and
 *  95 % CI said in the frame's tooltip. */
function PooledFrameTip({ active, payload, tip, at, unit }: { active?: boolean; payload?: { payload?: { label?: string; v?: number | null } & Record<string, unknown> }[];
  tip: (lines: string[] | null, x: number, y: number) => void; at: { current: { x: number; y: number } }; unit: string }) {
  const d = active ? payload?.[0]?.payload : undefined;
  const ci = d ? (Object.entries(d).find(([k]) => k.startsWith('ci_'))?.[1] as [number, number] | undefined) : undefined;
  const key = d ? `${d.label}|${d.v}` : '';
  useEffect(() => {
    tip(d ? [String(d.label ?? ''), `${fmt(Number(d.v), 1)} ${unit}${ci ? ` (95% CI ${fmt(ci[0], 1)} … ${fmt(ci[1], 1)})` : ''}`] : null, at.current.x, at.current.y);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
