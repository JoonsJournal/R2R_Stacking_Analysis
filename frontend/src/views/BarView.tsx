import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { Shell } from '../components/Shell';
import { useAsync } from '../hooks';
import { colorAt, colorValues, cssColor } from '../lib/colors';
import { barHref, fmt, shapeName } from '../lib/format';
import { cornerArms, cornerLabel, planCorners } from '../lib/geometry';
import { cumulativeIndices } from '../lib/stats';
import { type LayerColor, useUI, type ViewMode, type ViewPreset } from '../store';
import Bar3D from './bar/Bar3D';
import LayerControl from './bar/LayerControl';
import LayerProfiles from './bar/LayerProfiles';
import { IndexCards, LayerDetail } from './bar/Panels';

const PRESET_LABELS: [ViewPreset, string][] = [['front', '정면'], ['side', '측면'], ['top', '상면'], ['iso', '등각']];
const MODE_LABELS: [ViewMode, string][] = [['all', '전체'], ['odd', '홀수층'], ['even', '짝수층']];
const COLOR_LABELS: [LayerColor, string][] = [['s', '배율 s̄'], ['t', '중심 |t|'], ['theta', '회전 θ'], ['residual', '잔차']];

export default function BarView() {
  const params = useParams();
  const uid = params.uid ?? null; // /bar/u/:uid (segment uid) or legacy /bar/:eq/:bar
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const ui = useUI();
  const [hoverXY, setHoverXY] = useState<[number, number] | null>(null);

  const [eqs] = useAsync(() => api.equipments(), []);
  const [detail, err, loading] = useAsync(
    () => (uid ? api.barByUid(uid, ui.ref, ui.refN, ui.viewMode)
      : api.bar(params.eq ?? '', Number(params.bar), ui.ref, ui.refN, null, ui.viewMode)),
    [uid, params.eq, params.bar, ui.ref, ui.refN, ui.viewMode]);
  const eq = detail?.equip_id ?? params.eq ?? '';
  const product = detail?.product ?? null;
  const [list] = useAsync(() => (eq ? api.bars(eq, product) : new Promise<never>(() => {})), [eq, product]);

  useEffect(() => {
    ui.set({ selectedLayer: null, hoverLayer: null, playing: false, playLayer: null, layerRange: [0, 100000] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, params.eq, params.bar]);

  // ?layer=N ↔ selected layer k (also from the ② layer heatmap). The URL is applied once per bar
  // (synced = uid it was applied for); only after that does k write back to the URL.
  const wantLayer = sp.get('layer');
  const synced = useRef<string | null>(null);
  useEffect(() => {
    if (!detail || (uid && detail.uid !== uid) || synced.current === detail.uid) return;
    synced.current = detail.uid;
    if (wantLayer == null) return;
    const i = detail.layers.layer_idx.indexOf(Number(wantLayer));
    if (i >= 0) ui.set({ selectedLayer: i });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail, wantLayer]);
  const k = ui.selectedLayer;
  useEffect(() => {
    if (!detail || synced.current !== detail.uid) return;
    const num = k != null && k < detail.layers.layer_idx.length ? String(detail.layers.layer_idx[k]) : null;
    const cur = new URLSearchParams(window.location.search);
    if (num === cur.get('layer')) return;
    if (num == null) cur.delete('layer'); else cur.set('layer', num);
    setSp(cur, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k, detail]);

  const n = detail?.layers.layer_idx.length ?? 0;
  const colorSpec = useMemo(() => (detail ? colorValues(detail.layers, ui.layerColor) : null), [detail, ui.layerColor]);
  const cum = useMemo(() => {
    if (!detail) return null;
    const L = detail.layers;
    const quads = planCorners(L, cornerArms(detail.nominal), 1);  // overlap: offset removed
    return cumulativeIndices(L.layer_idx, L.tx, L.ty, L.sx.map((x, i) => (x + L.sy[i]) / 2), quads, 4 * detail.nominal.a_um * detail.nominal.b_um);
  }, [detail]);

  const hover = ui.hoverLayer;
  const L = detail?.layers;

  const crumbs = (
    <>
      <label htmlFor="eq">설비</label>
      <select id="eq" className="select" value={eq} onChange={(e) => nav(`/roll/${encodeURIComponent(e.target.value)}`)}>
        {(eqs ?? [{ equip_id: eq }]).map((e) => <option key={e.equip_id}>{e.equip_id}</option>)}
      </select>
      {product && <><span className="muted">›</span><span className="chip">{product}</span></>}
      <span className="muted">›</span>
      <label htmlFor="bar">Bar</label>
      <select id="bar" className="select" value={detail?.uid ?? ''} onChange={(e) => nav(barHref(e.target.value))}>
        {(list?.bars ?? []).filter((b) => b.usable).map((b) => (
          <option key={b.uid} value={b.uid}>
            {b.label}{b.start_time ? ` · ${b.start_time.slice(5, 16).replace('T', ' ')}` : ''} · {b.roll_id} · {b.status === 'ng' ? 'NG' : shapeName(b.shape_label, b.shape_kinds)}{b.layer_mismatch ? ` · ${b.n_layers}층` : ''}{b.measurement_suspect ? ' · 측정의심' : ''}
          </option>
        ))}
      </select>
      {detail && <span className="chip">{detail.roll_id} · {detail.epoch_id}</span>}
      <button className="btn sm" onClick={() => nav(`/roll/${encodeURIComponent(eq)}${product ? `?product=${encodeURIComponent(product)}` : ''}`)}>② 롤 보기로</button>
    </>
  );

  return (
    <Shell crumbs={crumbs}>
      {err && <div className="panel">불러오기 실패: {err}</div>}
      {!detail && !err && <div className="panel empty">bar 데이터를 불러오는 중…</div>}
      {detail && colorSpec && cum && L && (
        <>
          <div className="grid-bar">
            <section className="panel" aria-label="Bar 3D 뷰">
              <div className="row">
                <span className="panel-title">Bar 3D · {eq} › {detail.label}{detail.status === 'ng' ? ' (NG 세그먼트 — 진단용)' : ''}</span>
                <span className="muted">{shapeName(detail.shape_label, detail.shape_kinds)} · {n}층{loading ? ' · 갱신 중…' : ''}</span>
                <div className="row" style={{ marginLeft: 'auto' }}>
                  <span className="seg" role="group" aria-label="보기 모드">
                    {MODE_LABELS.map(([k, l]) => (
                      <button key={k} className={`btn sm${ui.viewMode === k ? ' primary' : ''}`} aria-pressed={ui.viewMode === k}
                        onClick={() => ui.set({ viewMode: k })}>{l}</button>
                    ))}
                  </span>
                  <label className="muted" htmlFor="ref">기준</label>
                  <select id="ref" className="select sm" value={ui.ref} onChange={(e) => ui.set({ ref: e.target.value as 'median' | 'early' })}>
                    <option value="median">bar 중앙값 (R0)</option>
                    <option value="early">초반 N층 중앙값 (R0′)</option>
                  </select>
                  {ui.ref === 'early' && (
                    <input type="number" min={1} max={200} value={ui.refN} className="select sm" style={{ width: 64 }}
                      onChange={(e) => ui.set({ refN: Math.max(1, Math.min(200, Number(e.target.value) || 20)) })} aria-label="N층" />
                  )}
                  <label className="muted" htmlFor="col">색</label>
                  <select id="col" className="select sm" value={ui.layerColor} onChange={(e) => ui.set({ layerColor: e.target.value as LayerColor })}>
                    {COLOR_LABELS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                </div>
              </div>
              <div className="viewport">
                <Bar3D detail={detail} colorSpec={colorSpec} exaggeration={ui.exaggeration} interactive onHoverXY={setHoverXY} stagger={ui.stagger} />
                <div className="overlay tl">
                  <span className="badge accent">가상 복원 (설계 레버 암 기준)</span>
                  <span className="badge">{ui.stagger ? `설계 홀짝 오프셋 실척 (짝수층 ${fmt(detail.nominal.parity_offset_um.even[0], 0)}, ${fmt(detail.nominal.parity_offset_um.even[1], 0)} µm) + 편차 ×${ui.exaggeration}` : `×${ui.exaggeration} 과장 (XY) · 설계 홀짝 오프셋 제거`}</span>
                  {ui.viewMode !== 'all' && <span className="badge accent">{ui.viewMode === 'odd' ? '홀수층만' : '짝수층만'}</span>}
                  <span className="badge">{detail.reference.label}</span>
                  {detail.measurement_suspect && <span className="badge suspect">측정의심 층 포함</span>}
                  {detail.nominal.is_default && <span className="badge warn" title="pattern_nominal/default.json">기본 설계값 사용 중</span>}
                </div>
                <div className="overlay tr">
                  {PRESET_LABELS.map(([k, l]) => (
                    <button key={k} className="btn sm" onClick={() => ui.setPreset(k)}>{l}</button>
                  ))}
                </div>
                <div className="overlay bl">
                  <Legend spec={colorSpec} />
                </div>
                {hoverXY && hover != null && hover < n && (
                  <div className="tooltip" style={{ left: hoverXY[0], top: hoverXY[1] }}>
                    <b>층 {L.layer_idx[hover]}</b><br />
                    t = ({fmt(L.tx[hover], 2)}, {fmt(L.ty[hover], 2)}) µm<br />
                    θ = {fmt(L.theta[hover], 0)} µrad · s = ({fmt(L.sx[hover], 0)}, {fmt(L.sy[hover], 0)}) ppm<br />
                    {L.layer_idx[hover] % 2 === 0 ? '짝수층' : '홀수층'}{L.grade ? ` · LayerGrad ${L.grade[hover]}` : ''}
                    {L.outlier_corner[hover] >= 0 && <><br />측정의심: {cornerLabel(detail.nominal, L.outlier_corner[hover])}</>}
                  </div>
                )}
              </div>
              <div className="row">
                <button className="btn primary sm" onClick={() => {
                  if (ui.playing) ui.set({ playing: false });
                  else ui.set({ playing: true, playLayer: ui.playLayer == null || ui.playLayer >= n - 1 ? 0 : ui.playLayer });
                }}>{ui.playing ? '❚❚ 일시정지' : '▶ 적층 애니메이션'}</button>
                <button className="btn sm" onClick={() => ui.set({ playing: false, playLayer: null })} disabled={ui.playLayer == null}>■ 전체</button>
                <label className="muted small">속도</label>
                <select className="select sm" value={ui.playSpeed} onChange={(e) => ui.set({ playSpeed: Number(e.target.value) })}>
                  {[30, 60, 120, 300].map((v) => <option key={v} value={v}>{v} 층/초</option>)}
                </select>
                <label className="small row" style={{ gap: 4 }} title="설계 홀짝 오프셋을 실척으로 더해 엇갈린 적층 구조를 그린다 (편차만 과장)">
                  <input type="checkbox" checked={ui.stagger} onChange={(e) => ui.set({ stagger: e.target.checked })} /> 실제 엇갈림 표시
                </label>
                <label className="muted small" htmlFor="exg">과장</label>
                <input id="exg" type="range" min={50} max={500} step={10} value={ui.exaggeration}
                  onChange={(e) => ui.set({ exaggeration: Number(e.target.value) })} />
                <span className="small">×{ui.exaggeration}</span>
              </div>
              <LayerControl L={L} />
              {ui.playLayer != null && <span className="badge accent">재생 위치: 층 {L.layer_idx[ui.playLayer]}</span>}
            </section>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <IndexCards detail={detail} cum={cum} head={ui.playLayer} />
              <LayerDetail detail={detail} />
            </div>
          </div>
          <section className="panel" aria-label="층 프로파일" style={{ height: 520 }}>
            <LayerProfiles detail={detail} yMap={null} />
          </section>
        </>
      )}
    </Shell>
  );
}

function Legend({ spec }: { spec: ReturnType<typeof colorValues> }) {
  const stops = Array.from({ length: 11 }, (_, i) => {
    const v = spec.diverging ? -spec.vmax + (2 * spec.vmax * i) / 10 : (spec.vmax * i) / 10;
    return cssColor(colorAt(spec, v));
  });
  return (
    <span className="badge" style={{ gap: 8 }}>
      색 = {spec.label} ({spec.note})
      <span style={{ display: 'inline-block', width: 120, height: 10, borderRadius: 3, background: `linear-gradient(90deg, ${stops.join(',')})` }} />
      {spec.diverging ? `${spec.negLabel} −${fmt(spec.vmax, 0)} … +${fmt(spec.vmax, 0)} ${spec.posLabel} ${spec.unit}` : `0 … ${fmt(spec.vmax, 1)} ${spec.unit}`}
      <span style={{ color: 'var(--c-suspect)' }}>■ 측정의심</span>
    </span>
  );
}
