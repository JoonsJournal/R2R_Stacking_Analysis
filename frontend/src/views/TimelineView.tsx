// ② 적층 설비 보기 — rows = equipments, x = time (site local), one bar per roll coloured by the roll
// mean of an index. Hover = roll summary; click (several, Ctrl / Shift or plain toggle) → panel →
// [롤 보기로 비교] opens ③ with just those rolls (same equipment · model; otherwise per equipment).
import { useMemo, useRef, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { api, type TimelineRoll, useDatasetId } from '../api';
import { LoadState } from '../components/LoadState';
import { Shell } from '../components/Shell';
import { useAsync } from '../hooks';
import { fmt, SHAPE_KO } from '../lib/format';
import { colorOf, limitsFor, type Scale } from '../lib/matrixColor';
import { useAppNav, withSticky } from '../lib/nav';
import { useUI } from '../store';

const METRICS: [string, string][] = [['Tilt', 'Tilt |g|'], ['Bow', 'Bow'], ['Zigzag', 'Zigzag'], ['BSI', 'BSI']];
const ROW_H = 30;
const LABEL_W = 96;
const ms = (s: string | null) => (s ? new Date(s).getTime() : NaN);
const hhmm = (s: string | null) => (s ? s.slice(5, 16).replace('T', ' ') : '-');

interface Picked { equip: string; roll: TimelineRoll }

export default function TimelineView() {
  const [sp, setSp] = useSearchParams();
  const nav = useAppNav();
  const metric = METRICS.some(([k]) => k === sp.get('metric')) ? sp.get('metric')! : 'Tilt';
  const model = sp.get('model');
  const ds = useDatasetId();
  const version = useUI((s) => s.dsVersion); // a merge into this dataset → refetch
  const [tl, err, loading, retry] = useAsync(() => (ds ? api.timeline(metric) : new Promise<never>(() => {})), [metric, ds, version]);
  const [hover, setHover] = useState<{ p: Picked; x: number; y: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [picked, setPicked] = useState<Picked[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const setParam = (k: string, v: string | null) => {
    const n = new URLSearchParams(sp);
    if (v == null) n.delete(k); else n.set(k, v);
    setSp(n, { replace: true });
  };

  const view = useMemo(() => {
    if (!tl?.period) return null;
    const t0 = ms(tl.period[0]), t1 = ms(tl.period[1]);
    const pad = Math.max((t1 - t0) * 0.01, 60_000);
    const models = [...new Set(tl.equipments.flatMap((e) => e.rolls.map((r) => r.product)))].sort();
    const rows = tl.equipments.map((e) => ({ equip: e.equip_id, rolls: e.rolls.filter((r) => !model || r.product === model) }));
    const days: number[] = [];
    const d = new Date(t0); d.setHours(0, 0, 0, 0);
    for (let t = d.getTime() + 86400_000; t < t1; t += 86400_000) days.push(t);
    return { t0: t0 - pad, t1: t1 + pad, rows, models, days };
  }, [tl, model]);
  const lim = limitsFor(metric);
  const scale: Scale = { kind: 'sequential', lo: 0, hi: (lim?.warning ?? 10) * 1.25, invert: false };

  const width = Math.max(600, (box.current?.clientWidth ?? 1000) - LABEL_W - 8) * zoom;
  const xOf = (t: number) => (view ? ((t - view.t0) / (view.t1 - view.t0)) * width : 0);
  const isPicked = (e: string, r: TimelineRoll) => picked.some((p) => p.equip === e && p.roll.roll_id === r.roll_id);
  const toggle = (p: Picked) => setPicked((cur) => (cur.some((x) => x.equip === p.equip && x.roll.roll_id === p.roll.roll_id)
    ? cur.filter((x) => !(x.equip === p.equip && x.roll.roll_id === p.roll.roll_id)) : [...cur, p]));
  const groups = useMemo(() => {
    const g = new Map<string, Picked[]>();
    picked.forEach((p) => { const k = `${p.equip}|${p.roll.product}`; g.set(k, [...(g.get(k) ?? []), p]); });
    return [...g.entries()];
  }, [picked]);
  const openRoll = (ps: Picked[]) => {
    const ids = ps.map((p) => p.roll.roll_id).join(',');
    nav(`/roll/${encodeURIComponent(ps[0].equip)}?product=${encodeURIComponent(ps[0].roll.product)}&only=${encodeURIComponent(ids)}&rolls=${encodeURIComponent(ids)}`);
  };

  const crumbs = (
    <>
      <span className="muted">② 적층 설비 보기{tl?.site ? ` — 사이트 ${tl.site}` : ''}</span>
      <label htmlFor="tl-metric" className="small">색</label>
      <select id="tl-metric" className="select sm" value={metric} onChange={(e) => setParam('metric', e.target.value === 'Tilt' ? null : e.target.value)}>
        {METRICS.map(([k, l]) => <option key={k} value={k}>롤 평균 {l}</option>)}
      </select>
      <label htmlFor="tl-model" className="small">모델</label>
      <select id="tl-model" className="select sm" value={model ?? ''} onChange={(e) => setParam('model', e.target.value || null)}>
        <option value="">전체</option>
        {(view?.models ?? []).map((m) => <option key={m} value={m}>{m}</option>)}
      </select>
    </>
  );

  if (!ds) return <Navigate to={withSticky('/data')} replace />;
  return (
    <Shell crumbs={crumbs}>
      {!tl && <LoadState err={err} label="적층 설비 타임라인을 불러오는 중…" onRetry={retry} />}
      {tl && !view && <div className="panel empty">이 데이터셋에 시각이 있는 롤이 없습니다</div>}
      {tl && view && (
        <div className="tl-page">
          <section className="panel tl-main" aria-label="적층 설비 타임라인">
            <div className="row">
              <span className="panel-title">설비별 롤 타임라인</span>
              <span className="small muted">행 = 설비 · 막대 = 롤(시작~끝) · 색 = 롤 평균 {metric} ({tl.unit}) · 클릭 = 선택(여러 개) · 빗금 = 앞 잘림 / 점선 = 적층 중{loading ? ' · 갱신 중…' : ''}</span>
              <span className="row" style={{ marginLeft: 'auto', gap: 4 }}>
                <button type="button" className="btn sm" onClick={() => setZoom((z) => Math.max(1, z / 1.5))} disabled={zoom <= 1}>−</button>
                <button type="button" className="btn sm" onClick={() => setZoom((z) => Math.min(30, z * 1.5))}>+</button>
                <button type="button" className="btn sm" onClick={() => setZoom(1)}>맞춤</button>
              </span>
            </div>
            <div className="tl-scroll" ref={box}>
              <svg width={LABEL_W + width + 8} height={view.rows.length * ROW_H + 28} data-testid="timeline" role="img" aria-label="설비 × 시간 롤 막대">
                <g transform={`translate(${LABEL_W},0)`}>
                  {view.days.map((t) => (
                    <g key={t}>
                      <line x1={xOf(t)} x2={xOf(t)} y1={0} y2={view.rows.length * ROW_H} stroke="var(--border)" />
                      <text x={xOf(t) + 3} y={view.rows.length * ROW_H + 16} fontSize={11} fill="var(--muted)">{`${String(new Date(t).getMonth() + 1).padStart(2, '0')}-${String(new Date(t).getDate()).padStart(2, '0')}`}</text>
                    </g>
                  ))}
                </g>
                {view.rows.map((row, i) => (
                  <g key={row.equip} transform={`translate(0,${i * ROW_H})`}>
                    <text x={6} y={ROW_H / 2 + 4} fontSize={12} fontWeight={600}>{row.equip}</text>
                    <line x1={LABEL_W} x2={LABEL_W + width} y1={ROW_H - 0.5} y2={ROW_H - 0.5} stroke="var(--border)" strokeDasharray="2 3" />
                    {row.rolls.map((r) => {
                      const x = LABEL_W + xOf(ms(r.start)), w = Math.max(3, xOf(ms(r.end)) - xOf(ms(r.start)));
                      const sel = isPicked(row.equip, r);
                      return (
                        <rect key={r.roll_id} x={x} y={5} width={w} height={ROW_H - 10} rx={3}
                          data-testid="tl-roll" data-equip={row.equip} data-roll={r.roll_id}
                          fill={colorOf(scale, r.mean)} stroke={sel ? 'var(--accent)' : r.in_progress ? 'var(--muted)' : 'rgba(0,0,0,.25)'}
                          strokeWidth={sel ? 3 : 1} strokeDasharray={r.in_progress ? '4 3' : undefined}
                          fillOpacity={r.head_cut ? 0.55 : 1} style={{ cursor: 'pointer' }}
                          onMouseMove={(e) => setHover({ p: { equip: row.equip, roll: r }, x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY })}
                          onMouseLeave={() => setHover(null)} onClick={() => toggle({ equip: row.equip, roll: r })} />
                      );
                    })}
                  </g>
                ))}
              </svg>
              {hover && (
                <div className="tooltip" style={{ left: hover.x + 14, top: hover.y + 10 }} data-testid="tl-tip">
                  <b>{hover.p.equip} · 롤 {hover.p.roll.roll_id.split('@')[0]}</b> ({hover.p.roll.product})<br />
                  {hhmm(hover.p.roll.start)} ~ {hhmm(hover.p.roll.end)}<br />
                  bar {hover.p.roll.n_bars}{hover.p.roll.n_ng ? ` · NG ${hover.p.roll.n_ng}` : ''} · bar {hover.p.roll.bar_from}–{hover.p.roll.bar_to}{hover.p.roll.layers ? ` · ${hover.p.roll.layers}층` : ''}<br />
                  롤 평균 {metric} {fmt(hover.p.roll.mean, 2)} {tl.unit}<br />
                  형상: {Object.entries(hover.p.roll.shape_counts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${SHAPE_KO[k] ?? k} ${n}`).join(' · ') || '-'}<br />
                  카메라 {hover.p.roll.layouts.join('/') || '-'}대{hover.p.roll.cam_off ? ` · OFF ${hover.p.roll.cam_off} bar` : ''}
                  {hover.p.roll.head_cut ? ' · 앞이 잘림' : ''}{hover.p.roll.in_progress ? ' · 적층 중' : ''}
                </div>
              )}
            </div>
            <div className="small muted">
              색: 0 → {lim ? `주의 ${lim.caution} · 경고 ${lim.warning}` : ''} {tl.unit} · 시간 = 사이트 현지 시각 · 로드되지 않은 기간은 비어 있음 (① 에서 로드)
            </div>
          </section>
          <aside className="panel tl-side" aria-label="선택한 롤">
            <span className="panel-title">선택한 롤 {picked.length ? `(${picked.length})` : ''}</span>
            {!picked.length && <div className="small muted">막대를 눌러 롤을 고르세요 (여러 개)</div>}
            {groups.map(([k, ps]) => (
              <div key={k} className="tl-group">
                <div className="small"><b>{ps[0].equip}</b> · {ps[0].roll.product}</div>
                {ps.map((p) => (
                  <div key={p.roll.roll_id} className="row small" style={{ gap: 6 }}>
                    <span>롤 {p.roll.roll_id.split('@')[0]} · {hhmm(p.roll.start)} · bar {p.roll.n_bars}</span>
                    <button type="button" className="btn sm" aria-label="선택 해제" onClick={() => toggle(p)}>✕</button>
                  </div>
                ))}
                <button type="button" className="btn sm primary" onClick={() => openRoll(ps)} data-testid="tl-open">③ 롤 보기로 비교</button>
              </div>
            ))}
            {groups.length > 1 && <div className="small warn-txt">설비·모델이 다른 롤이 섞여 있습니다 — 설비·모델별로 엽니다 (레버 암이 다를 수 있음)</div>}
            {picked.length > 0 && <button type="button" className="btn sm" onClick={() => setPicked([])}>선택 비우기</button>}
            <div className="small muted" style={{ marginTop: 12 }}>아래 설비 요약·비교 패널은 다음 버전에서 추가됩니다.</div>
          </aside>
        </div>
      )}
    </Shell>
  );
}
