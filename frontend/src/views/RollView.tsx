import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Area, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis,
} from 'recharts';
import { api, type BarSummary, type EpochInfo, type EquipmentSummary, type PooledWindow, type Ribbon } from '../api';
import { ShapeIcon } from '../components/ShapeIcon';
import { Shell } from '../components/Shell';
import thresholds from '../config/thresholds.json';
import { useAsync } from '../hooks';
import { colorValues, type Limits, status, tileColor } from '../lib/colors';
import { barHref, fmt, num, SHAPE_COLOR, SHAPE_KO, shapeName } from '../lib/format';
import { useUI } from '../store';

const Bar3D = lazy(() => import('./bar/Bar3D'));

const METRICS: [string, string][] = [
  ['Tilt', 'Tilt'], ['Bow', 'Bow'], ['Zigzag', 'Zigzag'], ['Parity', 'Parity 엇갈림'], ['Scale', 'Scale-profile'], ['Twist', 'Twist'],
  ['Periodicity', 'Periodicity'], ['Overlap', 'Overlap'], ['Envelope', 'Envelope'], ['BSI', 'BSI'], ['Placement', '배치 B (R1 기준)'],
];
const LIMITS = thresholds as unknown as Record<string, Limits>;

export default function RollView() {
  const eq = useParams().eq ?? '';
  const [sp, setSp] = useSearchParams();
  const roll = sp.get('roll') ?? 'ALL';
  const nav = useNavigate();
  const metric = useUI((s) => s.rollMetric);
  const selection = useUI((s) => s.rollSelection);
  const set = useUI((s) => s.set);
  const toggle = useUI((s) => s.toggleRollSelection);

  const [eqs] = useAsync(() => api.equipments(), []);
  const eqInfo = eqs?.find((e) => e.equip_id === eq);
  const product = sp.get('product') ?? eqInfo?.products[0]?.product ?? null;
  const ready = eqs != null;
  const [ribbon, err] = useAsync(() => (ready ? api.ribbon(eq, metric, product) : new Promise<never>(() => {})), [eq, metric, product, ready]);
  const [bars] = useAsync(() => (ready ? api.bars(eq, product) : new Promise<never>(() => {})), [eq, product, ready]);
  useEffect(() => set({ rollSelection: [] }), [eq, product, set]);
  // prefetch the other ribbon metrics and default pooled trend of this equipment·product (server pre-aggregated)
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => {
      METRICS.forEach(([m]) => api.ribbon(eq, m, product).catch(() => {}));
      api.pooled(eq, 'scale_profile', 10, product).catch(() => {});
      api.heatmap(eq, 'tx', product).catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [eq, product, ready]);

  const lim = LIMITS[metric];
  const prodInfo = eqInfo?.products.find((p) => p.product === product);
  const setParam = (k: string, v: string | null) => {
    const next = new URLSearchParams(sp);
    if (v == null) next.delete(k); else next.set(k, v);
    if (k === 'product') next.delete('roll');
    setSp(next);
  };

  const crumbs = (
    <>
      <label htmlFor="eq">설비</label>
      <select id="eq" className="select" value={eq} onChange={(e) => nav(`/roll/${encodeURIComponent(e.target.value)}`)}>
        {(eqs ?? [{ equip_id: eq } as EquipmentSummary]).map((e) => <option key={e.equip_id}>{e.equip_id}</option>)}
      </select>
      <span className="muted">›</span>
      <label htmlFor="product">품번</label>
      <select id="product" className="select" value={product ?? ''} onChange={(e) => setParam('product', e.target.value)}>
        {(eqInfo?.products ?? []).map((p) => (
          <option key={p.product} value={p.product}>{p.product} (bar {p.n_bars}{p.n_ng ? ` · NG ${p.n_ng}` : ''})</option>
        ))}
      </select>
      <span className="muted">›</span>
      <label htmlFor="roll">롤</label>
      <select id="roll" className="select" value={roll} onChange={(e) => setParam('roll', e.target.value === 'ALL' ? null : e.target.value)}>
        <option value="ALL">전체 롤 (bar {prodInfo?.n_bars ?? '…'}개)</option>
        {ribbon?.rolls.map((r) => <option key={r.roll_id} value={r.roll_id}>{r.roll_id}{r.estimated ? ' (추정)' : ''} (bar {r.n_bars}{r.n_ng ? ` · NG ${r.n_ng}` : ''})</option>)}
      </select>
      {prodInfo?.nominal_default && <span className="chip warn" title="pattern_nominal/default.json">기본 설계값 사용 중</span>}
    </>
  );

  return (
    <Shell crumbs={crumbs}>
      {err && <div className="panel">불러오기 실패: {err}</div>}
      {!(ribbon && bars) && !err && <div className="panel empty">롤 데이터를 불러오는 중…</div>}
      {ribbon && bars && (
        <RollBody ribbon={ribbon} bars={bars.bars} roll={roll} metric={metric} lim={lim}
          selection={selection} onMetric={(m) => set({ rollMetric: m })}
          onTile={(uid, multi) => (multi ? toggle(uid) : nav(barHref(uid)))} />
      )}
    </Shell>
  );
}

type Tile = Ribbon['bars'][number] & { trend: number | null };

const hm = (t: string) => t.replace('T', ' ').slice(5, 16);

function epochTitle(e: EpochInfo): string {
  const src = e.source === 'maintenance' ? '유지보수 기록' : {
    maintenance: '유지보수 기록', detected: '이 품번에서 자동 검출',
    self: `다른 품번(${e.detected_in.join(', ')})에서 검출 → 이 품번의 계단으로 위치 결정(자체 검출)`,
    propagated: `다른 품번(${e.detected_in.join(', ')})에서 검출됨`,
  }[e.evidence] ?? e.source;
  const iv = e.interval && e.interval[0] !== e.interval[1] ? ` · 경계 구간 ${hm(e.interval[0])} ~ ${hm(e.interval[1])}` : '';
  const unc = e.n_uncertain ? ` · epoch 불확실 bar ${e.n_uncertain}개` : '';
  return `${e.epoch_id} 시작 · ${src}${e.confirmed_by_detection && e.source === 'maintenance' ? ' · 배치 점프 검출 확인' : ''}${iv}${unc}`;
}

function RollBody({ ribbon, bars, roll, metric, lim, selection, onMetric, onTile }: {
  ribbon: Ribbon; bars: BarSummary[]; roll: string; metric: string; lim: Limits; selection: string[];
  onMetric: (m: string) => void; onTile: (uid: string, multi: boolean) => void;
}) {
  const [multi, setMulti] = useState(false);
  const inRoll = (rid: string) => roll === 'ALL' || rid === roll;
  const tiles: Tile[] = ribbon.bars.map((b, i) => ({ ...b, trend: ribbon.trend[i] })).filter((b) => inRoll(b.roll_id));
  const barMap = useMemo(() => new Map(bars.map((b) => [b.uid, b])), [bars]);
  const rolls = ribbon.rolls.filter((r) => inRoll(r.roll_id));
  const rollStarts = new Set(rolls.slice(1).map((r) => r.index_from));
  const first = tiles[0]?.index ?? 0;
  const last = tiles[tiles.length - 1]?.index ?? 0;
  const visibleEpochs = ribbon.epochs.filter((e) => e.index >= first && e.index <= last);
  const epochAt = new Map(visibleEpochs.map((e) => [e.index, e]));
  const valid = tiles.filter((t) => t.status === 'valid');
  const cols = tiles.map((t) => (t.status === 'ng' ? '0.45fr' : '1fr')).join(' ');
  const minW = Math.max(760, valid.length * 16 + (tiles.length - valid.length) * 8);
  const lbl = (i: number) => ribbon.bars[i]?.label ?? '';

  return (
    <>
      <section className="panel" aria-label="롤 리본">
        <div className="row">
          <span className="panel-title">롤 리본 · {ribbon.equip_id} · {ribbon.product} · {roll === 'ALL' ? rolls.map((r) => r.roll_id).join(' + ') : roll}</span>
          <span className="muted">bar {valid.length}개{tiles.length > valid.length ? ` + NG ${tiles.length - valid.length}` : ''} · 타일 색 = {metric} ({ribbon.unit || '무차원'})</span>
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
            <div className="ribbon" style={{ gridTemplateColumns: cols, minWidth: minW }}>
              {tiles.map((t) => {
                const r = rolls.find((x) => x.index_from === t.index);
                return (
                  <div key={`r${t.uid}`} style={{ height: 14, fontSize: 10, position: 'relative' }}>
                    {r || t.index === first ? <span className="muted" style={{ position: 'absolute', left: 0, whiteSpace: 'nowrap' }}>▏{t.roll_id}{(r ?? rolls[0])?.estimated ? ' (추정)' : ''}</span> : null}
                  </div>
                );
              })}
              {tiles.map((t) => {
                const ep = epochAt.get(t.index);
                return (
                  <div key={`e${t.uid}`} style={{ height: 14, fontSize: 10, position: 'relative' }}>
                    {ep && <span title={epochTitle(ep)} style={{ position: 'absolute', left: 0, color: 'var(--epoch)', whiteSpace: 'nowrap', fontWeight: 700, opacity: ep.propagated ? 0.65 : 1 }}>{ep.propagated ? '▽' : '▼'} {ep.epoch_id}{ep.propagated ? ' (다른 품번)' : ''}</span>}
                  </div>
                );
              })}
              {tiles.map((t) => {
                const b = barMap.get(t.uid);
                const ep = epochAt.get(t.index);
                const ng = t.status === 'ng';
                const shown = ng ? null : t.significance && t.significance !== 'confirmed' ? 0 : t.value;
                const tip = [
                  `${t.label} · ${t.roll_id} · ${t.epoch_id}${t.start_time ? ` · ${t.start_time.replace('T', ' ').slice(0, 16)}` : ''}`,
                  ng ? `NG 세그먼트 (적층 중단) — ${t.n_layers}층, 진단용 지수만 · 추세·풀링·통계 제외` : `${metric} = ${fmt(t.value, 2)} ${ribbon.unit}`,
                  !ng && b ? shapeName(b.shape_label, b.shape_kinds) : '',
                  t.layer_mismatch ? `층수 불일치 ${t.n_layers}/${t.ref_layers ?? '?'} — 풀링 제외` : '',
                  t.restarts ? `재시작 ${t.restarts}회 후 완주` : '',
                  t.bar_reset ? 'bar 번호 리셋' : '',
                  t.epoch_uncertain ? 'epoch 불확실 — 다른 품번에서 검출된 경계 구간 안에 적층됨: R1·풀링·층수 기준에서 제외 (지수는 유지)' : '',
                  !ng && t.significance === 'weak' ? '약한 신호 (2<|t|≤3) — 색 미반영' : !ng && t.significance === 'none' ? '유의하지 않음 — 색 미반영' : '',
                  t.measurement_suspect ? '측정의심' : '',
                  !t.usable ? '지수 계산 불가 (층 부족 또는 모서리 채널 비활성)' : '',
                ].filter(Boolean).join('\n');
                return (
                  <button key={t.uid} type="button" disabled={!t.usable && !ng}
                    className={`tile${selection.includes(t.uid) ? ' sel' : ''}${t.measurement_suspect ? ' suspect' : ''}${ng ? ' ng' : ''}${t.layer_mismatch ? ' mismatch' : ''}`}
                    style={{ background: ng ? undefined : tileColor(shown, lim), borderLeft: ep ? `3px ${ep.propagated ? 'dashed' : 'solid'} var(--epoch)` : undefined }}
                    title={tip}
                    onClick={(e) => t.usable && onTile(t.uid, multi || e.shiftKey || e.metaKey || e.ctrlKey)}>
                    <span className="lab">{ng ? 'NG' : t.bar_id}</span>
                    {!ng && t.significance === 'weak' && <span className="weak-dot" />}
                    {t.restarts > 0 && <span className="rs" aria-label="재시작">↻</span>}
                    {t.epoch_uncertain && <span className="uq" aria-label="epoch 불확실">?</span>}
                    {t.layer_mismatch && <span className="nl">{t.n_layers}층</span>}
                    {!ng && <span style={{ color: SHAPE_COLOR[t.shape_label] }}>{t.shape_label === 'normal' ? '' : (SHAPE_KO[t.shape_label] ?? '').slice(0, 2)}</span>}
                  </button>
                );
              })}
            </div>
            <div className="row small muted" style={{ justifyContent: 'space-between', minWidth: minW, marginTop: 4 }}>
              <span>{lbl(first)}{tiles[0]?.start_time ? ` · ${tiles[0].start_time.slice(0, 16).replace('T', ' ')}` : ''}</span>
              <span>적층 순서 (세그먼트 시작 시각 · 웹 소비 길이 환산은 롤 길이·인덱스 피치 확보 후 [확인필요])</span>
              <span>{lbl(last)}{tiles[tiles.length - 1]?.start_time ? ` · ${tiles[tiles.length - 1].start_time!.slice(0, 16).replace('T', ' ')}` : ''}</span>
            </div>
          </div>
          <span className="small muted" style={{ width: 54, textAlign: 'right', alignSelf: 'center' }}>롤 끝<br />(내경)</span>
        </div>

        <div className="legend">
          <span><span className="sw" style={{ background: 'var(--st-ok-bg)' }} />정상</span>
          <span><span className="sw" style={{ background: 'var(--st-caution-bg)' }} />주의 ({lim.lower ? '≤' : '≥'}{lim.caution})</span>
          <span><span className="sw" style={{ background: 'var(--st-warning-bg)' }} />경고 ({lim.lower ? '≤' : '≥'}{lim.warning})</span>
          <span><span className="sw" style={{ background: '#fff', boxShadow: 'inset 0 0 0 2px var(--c-suspect)' }} />측정의심</span>
          <span><span className="sw" style={{ background: 'var(--ng-bg)' }} />NG 세그먼트 (중단분)</span>
          <span><span className="sw" style={{ background: '#fff', outline: '2px dashed var(--st-caution)', outlineOffset: -2 }} />층수 불일치</span>
          <span>↻ 재시작 후 완주</span>
          {ribbon.bars.some((b) => b.epoch_uncertain) && <span><b style={{ color: 'var(--epoch)' }}>?</b> epoch 불확실 (경계 구간 안 — R1·풀링 제외)</span>}
          {ribbon.bars.some((b) => b.significance) && <span><span className="sw" style={{ borderRadius: '50%', border: '1.5px solid var(--st-caution)', background: '#fff', width: 9, height: 9 }} />약한 신호 (색은 확정 |t|&gt;3 만 반영)</span>}
          <span>· 타일 클릭 → Bar 3D 뷰 · Shift/⌘+클릭 또는 "다중 선택" → 나란히 비교 (최대 3)</span>
          {visibleEpochs.map((e) => (
            <span key={e.epoch_id} style={{ marginLeft: 'auto', color: 'var(--epoch)', fontWeight: 700 }}>
              {e.propagated ? '▽' : '▼'} epoch 경계 {lbl(e.index)} ({epochTitle(e)})
            </span>
          ))}
        </div>
      </section>

      <PooledPanel eq={ribbon.equip_id} product={ribbon.product} metric={metric} first={first} last={last}
        epochs={visibleEpochs.map((e) => e.index)} rollStarts={[...rollStarts]} label={lbl} />

      <section className="grid-3">
        <div className="panel" style={{ gridColumn: 'span 2' }}>
          <TrendChart tiles={tiles} ribbon={ribbon} lim={lim} metric={metric} epochs={visibleEpochs.map((e) => e.index)} rollStarts={[...rollStarts]} label={lbl} />
        </div>
        <RollSummaryCard tiles={tiles} bars={bars.filter((b) => inRoll(b.roll_id))} ribbon={ribbon} lim={lim} metric={metric} roll={roll} />
      </section>

      <section className="grid-2">
        <HeatmapPanel eq={ribbon.equip_id} product={ribbon.product} uids={new Set(tiles.map((t) => t.uid))}
          epochUids={visibleEpochs.map((e) => ribbon.bars[e.index]?.uid).filter(Boolean) as string[]} />
        <SmallMultiples selection={selection} bars={barMap} />
      </section>
    </>
  );
}

function TrendChart({ tiles, ribbon, lim, metric, epochs, rollStarts, label }: {
  tiles: Tile[]; ribbon: Ribbon; lim: Limits; metric: string; epochs: number[]; rollStarts: number[]; label: (i: number) => string;
}) {
  const rollIds = [...new Set(tiles.map((t) => t.roll_id))];
  const data = tiles.filter((t) => t.status === 'valid').map((t) => ({ bar: t.index, v: t.value, [`trend_${t.roll_id}`]: t.trend }));
  const signs = lim.abs ? [1, -1] : [1];
  return (
    <>
      <span className="panel-title">{metric} 추세 (bar 순)</span>
      <span className="panel-sub">점 = bar 값 (NG 세그먼트 제외) · 실선 = 롤별 1차 추세 · 점선 = 주의/경고 한계 (frontend/src/config/thresholds.json) · 보라 = epoch 경계 · x = 적층 순서</span>
      <div style={{ height: 240 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: -4 }}>
            <CartesianGrid stroke="#EEF0F3" />
            <XAxis dataKey="bar" type="number" domain={['dataMin', 'dataMax']} tick={{ fontSize: 10 }} allowDecimals={false} tickFormatter={(i) => String(ribbon.bars[i]?.bar_id ?? '')} />
            <YAxis tick={{ fontSize: 10 }} width={48} label={{ value: ribbon.unit, angle: -90, position: 'insideLeft', fontSize: 10, dx: 12 }} />
            <Tooltip formatter={(v) => fmt(Number(v), 2)} labelFormatter={(l) => label(Number(l))} />
            {signs.flatMap((s) => [
              <ReferenceLine key={`c${s}`} y={s * lim.caution} stroke="var(--st-caution)" strokeDasharray="4 3" label={s > 0 ? { value: '주의 한계', fontSize: 9, fill: '#B45309', position: 'insideTopLeft' } : undefined} />,
              <ReferenceLine key={`w${s}`} y={s * lim.warning} stroke="var(--st-warning)" strokeDasharray="4 3" label={s > 0 ? { value: '경고 한계', fontSize: 9, fill: '#B91C1C', position: 'insideTopLeft' } : undefined} />,
            ])}
            {rollStarts.map((b) => <ReferenceLine key={`r${b}`} x={b - 0.5} stroke="#9AA3AF" label={{ value: '롤 경계', fontSize: 9, fill: '#5B6470', position: 'insideBottomRight' }} />)}
            {epochs.map((b) => <ReferenceLine key={`e${b}`} x={b - 0.5} stroke="var(--epoch)" strokeWidth={2} strokeDasharray="3 3" label={{ value: `epoch 경계 ${label(b)}`, fontSize: 10, fill: '#6B3FA0', position: 'insideTopRight' }} />)}
            {rollIds.map((r) => <Line key={r} dataKey={`trend_${r}`} stroke="#174A97" dot={false} strokeWidth={2} isAnimationActive={false} connectNulls={false} name={`추세 ${r}`} />)}
            <Scatter dataKey="v" fill="#C25E00" isAnimationActive={false} name={metric} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}

function RollSummaryCard({ tiles: all, bars: allBars, ribbon, lim, metric, roll }: {
  tiles: Ribbon['bars']; bars: BarSummary[]; ribbon: Ribbon; lim: Limits; metric: string; roll: string;
}) {
  const tiles = all.filter((t) => t.status === 'valid' && t.usable);
  const bars = allBars.filter((b) => b.status === 'valid' && b.usable);
  const nNg = all.filter((t) => t.status === 'ng').length;
  const nMis = all.filter((t) => t.layer_mismatch).length;
  const nRestart = all.filter((t) => t.restarts > 0).length;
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
        <div className="card"><div className="k">NG 세그먼트 · 재시작 bar</div><div className="v" style={{ color: nNg ? 'var(--ng)' : undefined }}>{nNg} · {nRestart}</div><div className="s">통계·추세 제외</div></div>
        <div className="card"><div className="k">층수 불일치</div><div className="v" style={{ color: nMis ? 'var(--st-caution)' : undefined }}>{nMis}</div><div className="s">기준 {[...new Set(ribbon.rolls.map((r) => r.ref_layers).filter((x) => x != null))].join('/') || '–'}층 · 풀링 제외</div></div>
        {summaries.map((s) => {
          const r = ribbon.rolls.find((x) => x.roll_id === s.roll_id)!;
          const span = r.index_to - r.index_from;
          return (
            <div className="card" key={s.roll_id}>
              <div className="k">{s.roll_id}{r.estimated ? ' (추정)' : ''} 시작↔끝 추세 차</div>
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

function HeatmapPanel({ eq, product, uids, epochUids }: { eq: string; product: string; uids: Set<string>; epochUids: string[] }) {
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

function MiniBar({ uid, summary }: { uid: string; summary?: BarSummary }) {
  const [detail] = useAsync(() => api.barByUid(uid, 'median', 20), [uid]);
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
      <span className="small">{summary?.label} · {summary ? shapeName(summary.shape_label, summary.shape_kinds) : ''} · BSI {fmt(summary?.bsi, 2)}</span>
      <Link className="small" to={barHref(uid)}>3D 로 열기 →</Link>
    </div>
  );
}

function SmallMultiples({ selection, bars }: { selection: string[]; bars: Map<string, BarSummary> }) {
  return (
    <div className="panel">
      <span className="panel-title">선택 bar 나란히 비교 (small multiples)</span>
      <span className="panel-sub">{selection.length ? `${selection.map((u) => bars.get(u)?.label ?? u).join(' · ')} — 같은 과장 배율(×200), 색 = 배율 s̄, 등각 뷰` : '리본에서 Shift/⌘+클릭 또는 "다중 선택" 으로 최대 3개 선택'}</span>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
        {selection.map((u) => <MiniBar key={u} uid={u} summary={bars.get(u)} />)}
      </div>
    </div>
  );
}

const POOLED_FOR: Record<string, string> = { Tilt: 'tilt', Bow: 'bow', Scale: 'scale_profile', Twist: 'twist' };
const POOLED_LABEL: Record<string, string> = { scale_profile: 'Scale-profile (호리병 −/배럴 +)', tilt: 'Tilt (평균 형상)', bow: 'Bow (평균 형상)', twist: 'Twist' };

function PooledPanel({ eq, product, metric, first, last, epochs, rollStarts, label }: {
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
