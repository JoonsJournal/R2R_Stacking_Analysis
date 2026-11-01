import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Area, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis,
} from 'recharts';
import { api, type BarSummary, type EquipmentSummary, type PooledWindow, type Ribbon } from '../api';
import { ShapeIcon } from '../components/ShapeIcon';
import { Shell } from '../components/Shell';
import thresholds from '../config/thresholds.json';
import { useAsync } from '../hooks';
import { colorValues, type Limits, status, tileColor } from '../lib/colors';
import { fmt, num, SHAPE_COLOR, SHAPE_KO, shapeName } from '../lib/format';
import { useUI } from '../store';

const Bar3D = lazy(() => import('./bar/Bar3D'));

const METRICS: [string, string][] = [
  ['Tilt', 'Tilt'], ['Bow', 'Bow'], ['Zigzag', 'Zigzag'], ['Parity', 'Parity 엇갈림'], ['Scale', 'Scale-profile'], ['Twist', 'Twist'],
  ['Periodicity', 'Periodicity'], ['Overlap', 'Overlap'], ['Envelope', 'Envelope'], ['BSI', 'BSI'], ['Placement', '배치 B (R1 기준)'],
];
const LIMITS = thresholds as unknown as Record<string, Limits>;

export default function RollView() {
  const eq = useParams().eq ?? 'EQ03';
  const [sp, setSp] = useSearchParams();
  const roll = sp.get('roll') ?? 'ALL';
  const nav = useNavigate();
  const metric = useUI((s) => s.rollMetric);
  const selection = useUI((s) => s.rollSelection);
  const set = useUI((s) => s.set);
  const toggle = useUI((s) => s.toggleRollSelection);

  const [eqs] = useAsync(() => api.equipments(), []);
  const [ribbon, err] = useAsync(() => api.ribbon(eq, metric), [eq, metric]);
  const [bars] = useAsync(() => api.bars(eq), [eq]);
  useEffect(() => set({ rollSelection: [] }), [eq, set]);

  const eqInfo = eqs?.find((e) => e.equip_id === eq);
  const lim = LIMITS[metric];

  const crumbs = (
    <>
      <label htmlFor="eq">설비</label>
      <select id="eq" className="select" value={eq} onChange={(e) => nav(`/roll/${e.target.value}`)}>
        {(eqs ?? [{ equip_id: eq } as EquipmentSummary]).map((e) => <option key={e.equip_id}>{e.equip_id}</option>)}
      </select>
      <span className="muted">›</span>
      <label htmlFor="roll">롤</label>
      <select id="roll" className="select" value={roll} onChange={(e) => setSp(e.target.value === 'ALL' ? {} : { roll: e.target.value })}>
        <option value="ALL">전체 롤 (bar {eqInfo?.n_bars ?? '…'}개)</option>
        {eqInfo?.rolls.map((r) => <option key={r.roll_id} value={r.roll_id}>{r.roll_id} (bar {r.bar_from}–{r.bar_to})</option>)}
      </select>
    </>
  );

  return (
    <Shell crumbs={crumbs}>
      {err && <div className="panel">불러오기 실패: {err}</div>}
      {!ribbon && !err && <div className="panel empty">롤 데이터를 불러오는 중…</div>}
      {ribbon && bars && (
        <RollBody ribbon={ribbon} bars={bars.bars} roll={roll} metric={metric} lim={lim}
          selection={selection} onMetric={(m) => set({ rollMetric: m })}
          onTile={(b, multi) => (multi ? toggle(b) : nav(`/bar/${eq}/${b}`))} />
      )}
    </Shell>
  );
}

function RollBody({ ribbon, bars, roll, metric, lim, selection, onMetric, onTile }: {
  ribbon: Ribbon; bars: BarSummary[]; roll: string; metric: string; lim: Limits; selection: number[];
  onMetric: (m: string) => void; onTile: (bar: number, multi: boolean) => void;
}) {
  const [multi, setMulti] = useState(false);
  const inRoll = (rid: string) => roll === 'ALL' || rid === roll;
  const tiles = ribbon.bars.map((b, i) => ({ ...b, trend: ribbon.trend[i] })).filter((b) => inRoll(b.roll_id));
  const barMap = useMemo(() => new Map(bars.map((b) => [b.bar_id, b])), [bars]);
  const epochs = ribbon.epochs;
  const epochStarts = new Map(epochs.map((e) => [e.bar_after, e]));
  const rolls = ribbon.rolls.filter((r) => inRoll(r.roll_id));
  const rollStarts = new Set(rolls.slice(1).map((r) => r.bar_from));
  const first = tiles[0]?.bar_id ?? 0;
  const last = tiles[tiles.length - 1]?.bar_id ?? 0;
  const visibleEpochs = epochs.filter((e) => e.bar_after >= first && e.bar_after <= last);

  return (
    <>
      <section className="panel" aria-label="롤 리본">
        <div className="row">
          <span className="panel-title">롤 리본 · {ribbon.equip_id} · {roll === 'ALL' ? rolls.map((r) => r.roll_id).join(' + ') : roll}</span>
          <span className="muted">bar {tiles.length}개 · 타일 색 = {metric} ({ribbon.unit || '무차원'})</span>
          <div className="row" style={{ marginLeft: 'auto' }}>
            <label className="muted" htmlFor="metric">지수</label>
            <select id="metric" className="select sm" value={metric} onChange={(e) => onMetric(e.target.value)}>
              {METRICS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <label className="small row" style={{ gap: 4 }}>
              <input type="checkbox" checked={multi} onChange={(e) => setMulti(e.target.checked)} /> 다중 선택
            </label>
          </div>
        </div>

        <div className="row" style={{ alignItems: 'stretch', flexWrap: 'nowrap' }}>
          <span className="small muted" style={{ width: 54, alignSelf: 'center' }}>롤 시작<br />(외경)</span>
          <div style={{ flex: '1 1 auto', overflowX: 'auto' }}>
            <div className="ribbon" style={{ gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))`, minWidth: Math.max(760, tiles.length * 16) }}>
              {tiles.map((t) => (
                <div key={`r${t.bar_id}`} style={{ height: 14, fontSize: 10, position: 'relative' }}>
                  {rollStarts.has(t.bar_id) || t.bar_id === first ? <span className="muted" style={{ position: 'absolute', left: 0, whiteSpace: 'nowrap' }}>▏{t.roll_id}</span> : null}
                </div>
              ))}
              {tiles.map((t) => {
                const ep = epochStarts.get(t.bar_id);
                return (
                  <div key={`e${t.bar_id}`} style={{ height: 14, fontSize: 10, position: 'relative' }}>
                    {ep && <span style={{ position: 'absolute', left: 0, color: 'var(--epoch)', whiteSpace: 'nowrap', fontWeight: 700 }}>▼ {ep.epoch_id}</span>}
                  </div>
                );
              })}
              {tiles.map((t) => {
                const b = barMap.get(t.bar_id);
                const ep = epochStarts.has(t.bar_id);
                return (
                  <button key={t.bar_id} type="button"
                    className={`tile${selection.includes(t.bar_id) ? ' sel' : ''}${t.measurement_suspect ? ' suspect' : ''}`}
                    style={{ background: tileColor(t.significance && t.significance !== 'confirmed' ? 0 : t.value, lim), borderLeft: ep ? '3px solid var(--epoch)' : undefined }}
                    title={`bar #${t.bar_id} · ${t.roll_id} · ${t.epoch_id}\n${metric} = ${fmt(t.value, 2)} ${ribbon.unit}\n${b ? shapeName(b.shape_label, b.shape_kinds) : ''}${t.significance === 'weak' ? '\n약한 신호 (2<|t|≤3) — 색 미반영' : t.significance === 'none' ? '\n유의하지 않음 — 색 미반영' : ''}${t.measurement_suspect ? '\n측정의심' : ''}`}
                    onClick={(e) => onTile(t.bar_id, multi || e.shiftKey || e.metaKey || e.ctrlKey)}>
                    <span className="lab">{t.bar_id}</span>
                    {t.significance === 'weak' && <span className="weak-dot" />}
                    <span style={{ color: SHAPE_COLOR[t.shape_label] }}>{t.shape_label === 'normal' ? '' : (SHAPE_KO[t.shape_label] ?? '').slice(0, 2)}</span>
                  </button>
                );
              })}
            </div>
            <div className="row small muted" style={{ justifyContent: 'space-between', minWidth: Math.max(760, tiles.length * 16), marginTop: 4 }}>
              <span>bar #{first}</span>
              <span>bar 순번 (웹 소비 길이 환산은 롤 길이·인덱스 피치 확보 후 [확인필요])</span>
              <span>bar #{last}</span>
            </div>
          </div>
          <span className="small muted" style={{ width: 54, textAlign: 'right', alignSelf: 'center' }}>롤 끝<br />(내경)</span>
        </div>

        <div className="legend">
          <span><span className="sw" style={{ background: 'var(--st-ok-bg)' }} />정상</span>
          <span><span className="sw" style={{ background: 'var(--st-caution-bg)' }} />주의 ({lim.lower ? '≤' : '≥'}{lim.caution})</span>
          <span><span className="sw" style={{ background: 'var(--st-warning-bg)' }} />경고 ({lim.lower ? '≤' : '≥'}{lim.warning})</span>
          <span><span className="sw" style={{ background: '#fff', boxShadow: 'inset 0 0 0 2px var(--c-suspect)' }} />측정의심</span>
          {ribbon.bars.some((b) => b.significance) && <span><span className="sw" style={{ borderRadius: '50%', border: '1.5px solid var(--st-caution)', background: '#fff', width: 9, height: 9 }} />약한 신호 (색은 확정 |t|&gt;3 만 반영)</span>}
          <span>· 타일 클릭 → Bar 3D 뷰 · Shift/⌘+클릭 또는 "다중 선택" → 나란히 비교 (최대 3)</span>
          {visibleEpochs.map((e) => (
            <span key={e.epoch_id} style={{ marginLeft: 'auto', color: 'var(--epoch)', fontWeight: 700 }}>
              ▼ epoch 경계 bar #{e.bar_after} ({e.epoch_id} 시작 · {e.source === 'maintenance' ? '유지보수 기록' : '자동 검출'}{e.confirmed_by_detection ? ' · 배치 점프 검출 확인' : ''})
            </span>
          ))}
        </div>
      </section>

      <PooledPanel eq={ribbon.equip_id} metric={metric} first={first} last={last}
        epochs={visibleEpochs.map((e) => e.bar_after)} rollStarts={[...rollStarts]} />

      <section className="grid-3">
        <div className="panel" style={{ gridColumn: 'span 2' }}>
          <TrendChart tiles={tiles} ribbon={ribbon} lim={lim} metric={metric} epochs={visibleEpochs.map((e) => e.bar_after)} rollStarts={[...rollStarts]} />
        </div>
        <RollSummaryCard tiles={tiles} bars={bars.filter((b) => inRoll(b.roll_id))} ribbon={ribbon} lim={lim} metric={metric} roll={roll} />
      </section>

      <section className="grid-2">
        <HeatmapPanel eq={ribbon.equip_id} filter={(b) => b >= first && b <= last} epochs={visibleEpochs.map((e) => e.bar_after)} />
        <SmallMultiples eq={ribbon.equip_id} selection={selection} bars={barMap} />
      </section>
    </>
  );
}

function TrendChart({ tiles, ribbon, lim, metric, epochs, rollStarts }: {
  tiles: (Ribbon['bars'][number] & { trend: number | null })[]; ribbon: Ribbon; lim: Limits; metric: string; epochs: number[]; rollStarts: number[];
}) {
  const rollIds = [...new Set(tiles.map((t) => t.roll_id))];
  const data = tiles.map((t) => ({ bar: t.bar_id, v: t.value, [`trend_${t.roll_id}`]: t.trend }));
  const signs = lim.abs ? [1, -1] : [1];
  return (
    <>
      <span className="panel-title">{metric} 추세 (bar 순)</span>
      <span className="panel-sub">점 = bar 값 · 실선 = 롤별 1차 추세 · 점선 = 주의/경고 한계 (frontend/src/config/thresholds.json) · 보라 = epoch 경계</span>
      <div style={{ height: 240 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: -4 }}>
            <CartesianGrid stroke="#EEF0F3" />
            <XAxis dataKey="bar" type="number" domain={['dataMin', 'dataMax']} tick={{ fontSize: 10 }} allowDecimals={false} />
            <YAxis tick={{ fontSize: 10 }} width={48} label={{ value: ribbon.unit, angle: -90, position: 'insideLeft', fontSize: 10, dx: 12 }} />
            <Tooltip formatter={(v) => fmt(Number(v), 2)} labelFormatter={(l) => `bar #${l}`} />
            {signs.flatMap((s) => [
              <ReferenceLine key={`c${s}`} y={s * lim.caution} stroke="var(--st-caution)" strokeDasharray="4 3" label={s > 0 ? { value: '주의 한계', fontSize: 9, fill: '#B45309', position: 'insideTopLeft' } : undefined} />,
              <ReferenceLine key={`w${s}`} y={s * lim.warning} stroke="var(--st-warning)" strokeDasharray="4 3" label={s > 0 ? { value: '경고 한계', fontSize: 9, fill: '#B91C1C', position: 'insideTopLeft' } : undefined} />,
            ])}
            {rollStarts.map((b) => <ReferenceLine key={`r${b}`} x={b - 0.5} stroke="#9AA3AF" label={{ value: '롤 경계', fontSize: 9, fill: '#5B6470', position: 'insideBottomRight' }} />)}
            {epochs.map((b) => <ReferenceLine key={`e${b}`} x={b - 0.5} stroke="var(--epoch)" strokeWidth={2} strokeDasharray="3 3" label={{ value: `epoch 경계 bar #${b}`, fontSize: 10, fill: '#6B3FA0', position: 'insideTopRight' }} />)}
            {rollIds.map((r) => <Line key={r} dataKey={`trend_${r}`} stroke="#174A97" dot={false} strokeWidth={2} isAnimationActive={false} connectNulls={false} name={`추세 ${r}`} />)}
            <Scatter dataKey="v" fill="#C25E00" isAnimationActive={false} name={metric} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}

function RollSummaryCard({ tiles, bars, ribbon, lim, metric, roll }: {
  tiles: Ribbon['bars']; bars: BarSummary[]; ribbon: Ribbon; lim: Limits; metric: string; roll: string;
}) {
  const st = { ok: 0, caution: 0, warning: 0, na: 0 };
  tiles.forEach((t) => { st[status(t.significance && t.significance !== 'confirmed' ? 0 : t.value, lim)]++; });
  const vals = tiles.map((t) => t.value).filter((v): v is number => v != null);
  const mean = vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length);
  const summaries = ribbon.roll_summary.filter((s) => roll === 'ALL' || s.roll_id === roll);
  const overlapMin = Math.min(...bars.map((b) => num(b.features, 'overlap_ratio')));
  const counts: Record<string, number> = {};
  bars.forEach((b) => { (b.shape_kinds.length ? b.shape_kinds : ['normal']).forEach((k) => { counts[k] = (counts[k] ?? 0) + 1; }); });
  const order = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  return (
    <div className="panel">
      <span className="panel-title">롤 요약</span>
      <div className="cards">
        <div className="card"><div className="k">정상 / 주의 / 경고</div><div className="v">{st.ok} / {st.caution} / {st.warning}</div></div>
        <div className="card"><div className="k">{metric} 평균</div><div className="v">{fmt(mean, 2)}<span className="u">{ribbon.unit}</span></div></div>
        {summaries.map((s) => {
          const r = ribbon.rolls.find((x) => x.roll_id === s.roll_id)!;
          const span = r.bar_to - r.bar_from;
          return (
            <div className="card" key={s.roll_id}>
              <div className="k">{s.roll_id} 시작↔끝 추세 차</div>
              <div className="v">{s.slope_per_bar != null ? `${s.slope_per_bar * span >= 0 ? '+' : ''}${fmt(s.slope_per_bar * span, 2)}` : '–'}<span className="u">{ribbon.unit}</span></div>
              <div className="s">p90 {fmt(s.p90, 2)}</div>
            </div>
          );
        })}
        <div className="card"><div className="k">Overlap 최소</div><div className="v">{fmt(overlapMin * 100, 2)}<span className="u">%</span></div></div>
      </div>
      <span className="panel-title" style={{ marginTop: 6 }}>형상 유형 분포 (bar 수, 복합은 중복 집계)</span>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11 }}>
        {order.map(([k, c]) => (
          <div key={k} className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
            <ShapeIcon kind={k} size={18} />
            <span style={{ width: 52 }} className="muted">{SHAPE_KO[k] ?? k}</span>
            <div className="bar-h"><div style={{ width: `${(100 * c) / bars.length}%`, background: SHAPE_COLOR[k] }} /></div>
            <span style={{ width: 20, textAlign: 'right' }}>{c}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const HEAT_PARAMS: [string, string][] = [['tx', 't_x (MD)'], ['ty', 't_y (CD)'], ['t', '|t|'], ['s', '배율 s̄'], ['theta', '회전 θ'], ['residual', '잔차']];

function HeatmapPanel({ eq, filter, epochs }: { eq: string; filter: (bar: number) => boolean; epochs: number[] }) {
  const [param, setParam] = useState('tx');
  const [hm] = useAsync(() => api.heatmap(eq, param), [eq, param]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const view = useMemo(() => {
    if (!hm) return null;
    const cols = hm.bar_ids.map((b, j) => [b, j] as const).filter(([b]) => filter(b));
    const diverging = !['t', 'residual'].includes(param);
    let vmax = 0;
    for (const row of hm.values) for (const [, j] of cols) { const v = row[j]; if (v != null) vmax = Math.max(vmax, Math.abs(v)); }
    return { cols, diverging, vmax: vmax || 1 };
  }, [hm, filter, param]);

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
              setHover(`bar #${col[0]} · 층 ${hm.layer_bins[i]}~ : ${fmt(hm.values[i][col[1]], 2)} ${hm.unit}`);
            }}
            onMouseLeave={() => setHover(null)} />
          {epochs.map((b) => {
            const row = view.cols.findIndex(([bb]) => bb === b);
            return row >= 0 ? <div key={b} style={{ position: 'absolute', left: 0, right: 0, top: `${(row / view.cols.length) * 100}%`, borderTop: '2px dashed var(--epoch)', pointerEvents: 'none' }} /> : null;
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

function MiniBar({ eq, bar, summary }: { eq: string; bar: number; summary?: BarSummary }) {
  const [detail] = useAsync(() => api.bar(eq, bar, 'median', 20), [eq, bar]);
  const spec = useMemo(() => (detail ? colorValues(detail.layers, 's') : null), [detail]);
  return (
    <div style={{ border: '1px solid var(--chip)', borderRadius: 6, padding: 6, display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'center' }}>
      <div style={{ width: '100%', height: 200 }}>
        {detail && spec ? (
          <Suspense fallback={null}>
            <Bar3D detail={detail} colorSpec={spec} exaggeration={200} mini range={[0, detail.layers.layer_idx.length - 1]} />
          </Suspense>
        ) : <div className="empty" style={{ minHeight: 200 }}>…</div>}
      </div>
      <span className="small">#{bar} · {summary ? shapeName(summary.shape_label, summary.shape_kinds) : ''} · BSI {fmt(summary?.bsi, 2)}</span>
      <Link className="small" to={`/bar/${eq}/${bar}`}>3D 로 열기 →</Link>
    </div>
  );
}

function SmallMultiples({ eq, selection, bars }: { eq: string; selection: number[]; bars: Map<number, BarSummary> }) {
  return (
    <div className="panel">
      <span className="panel-title">선택 bar 나란히 비교 (small multiples)</span>
      <span className="panel-sub">{selection.length ? `bar ${selection.map((b) => `#${b}`).join(' · ')} — 같은 과장 배율(×200), 색 = 배율 s̄, 등각 뷰` : '리본에서 Shift/⌘+클릭 또는 "다중 선택" 으로 최대 3개 선택'}</span>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
        {selection.map((b) => <MiniBar key={b} eq={eq} bar={b} summary={bars.get(b)} />)}
      </div>
    </div>
  );
}

const POOLED_FOR: Record<string, string> = { Tilt: 'tilt', Bow: 'bow', Scale: 'scale_profile', Twist: 'twist' };
const POOLED_LABEL: Record<string, string> = { scale_profile: 'Scale-profile (호리병 −/배럴 +)', tilt: 'Tilt (평균 형상)', bow: 'Bow (평균 형상)', twist: 'Twist' };

function PooledPanel({ eq, metric, first, last, epochs, rollStarts }: {
  eq: string; metric: string; first: number; last: number; epochs: number[]; rollStarts: number[];
}) {
  const [pm, setPm] = useState(POOLED_FOR[metric] ?? 'scale_profile');
  const [k, setK] = useState(10);
  useEffect(() => { if (POOLED_FOR[metric]) setPm(POOLED_FOR[metric]); }, [metric]);
  const [pooled] = useAsync(() => api.pooled(eq, pm, k), [eq, pm, k]);
  const wins = (pooled?.windows ?? []).filter((w) => w.center >= first && w.center <= last);
  const segs = [...new Set(wins.map((w) => `${w.epoch_id}|${w.roll_id}`))];
  const data = wins.map((w) => ({
    x: w.center, v: w.value, tier: w.tier,
    [`v_${w.epoch_id}|${w.roll_id}`]: w.value,
    [`ci_${w.epoch_id}|${w.roll_id}`]: [w.ci95_lo, w.ci95_hi] as [number, number], label: `bar ${w.bar_from}–${w.bar_to} (n=${w.n_bars}) · t=${w.t.toFixed(1)}`,
  }));
  const nConf = wins.filter((w) => w.tier === 'confirmed').length;
  const best = wins.reduce<PooledWindow | null>((b, w) => (!b || Math.abs(w.t) > Math.abs(b.t) ? w : b), null);
  return (
    <section className="panel" aria-label="풀링 프로파일 추세">
      <div className="row">
        <span className="panel-title">풀링 프로파일 추세 · 연속 {k}개 bar 이동창</span>
        <span className="panel-sub">같은 epoch·롤 안의 bar 층 프로파일을 평균해 단일 bar 검출 한계(~44 ppm) 아래의 경향을 본다 · 띠 = 95% CI (HAC) · ● 확정 |t|&gt;3 · ○ 약한 신호</span>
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
        {best && <span className="chip">최대 |t|: bar {best.bar_from}–{best.bar_to} → {fmt(best.value, 1)} {pooled?.unit} (95% CI {fmt(best.ci95_lo, 1)}…{fmt(best.ci95_hi, 1)}, t={fmt(best.t, 1)})</span>}
      </div>
      <div style={{ height: 200 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -4 }}>
            <CartesianGrid stroke="#EEF0F3" />
            <XAxis dataKey="x" type="number" domain={[first, last]} tick={{ fontSize: 10 }} allowDecimals={false} label={{ value: '창 중심 bar', fontSize: 10, position: 'insideBottomRight', dy: 8 }} />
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
