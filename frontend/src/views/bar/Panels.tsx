import { useMemo } from 'react';
import {
  CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import type { BarDetail } from '../../api';
import { ShapeIcon } from '../../components/ShapeIcon';
import { SMOOTH_WINDOW } from '../../lib/colors';
import { fmt, num, SHAPE_KO, shapeName } from '../../lib/format';
import { CORNER_COLORS, cornerArms, cornerLabel, CORNERS, planCorners } from '../../lib/geometry';
import { clipConvex, type Cumulative, linfit, movingAvg, polyArea, type Pt, quadfit } from '../../lib/stats';
import { useUI } from '../../store';
import thresholds from '../../../../backend/barshape/thresholds.json';

const LAB = thresholds.labels;

// ---------------------------------------------------------------- index cards

interface CardDef {
  key: string; title: string; color: string; unit: string; value: number; sub: string; hit: boolean;
  ci?: number; // 95% CI half-width (display units), symmetric scalar indices
  ciRange?: [number, number]; // asymmetric 95% CI (profile likelihood) for vector magnitudes
  tier?: 'confirmed' | 'weak' | 'none'; // two-tier label state; 'none' → greyed out
}

/** Significance of an engine index: |t| > t_min, and its 95% CI half-width scaled to display units. */
function sig(f: Record<string, unknown>, key: string, scale = 1): { ci: number; significant: boolean; t: number } {
  const t = num(f, `${key}_t`);
  return { ci: 1.96 * num(f, `${key}_se`) * scale, significant: Math.abs(t) > LAB.t_min, t };
}

export function IndexCards({ detail, cum, head }: { detail: BarDetail; cum: Cumulative; head: number | null }) {
  const f = detail.features;
  const live = head != null;
  const k = head ?? 0;
  const tilt = live ? cum.tilt100[k] : num(f, 'tilt_um_per_layer') * 100;
  const bow = live ? cum.bow[k] : num(f, 'bow_um');
  const zz = live ? NaN : num(f, 'zigzag_um_per_100');
  const par = live ? cum.parity[k] : num(f, 'parity_offset_error_um');
  const sp = live ? cum.scaleProfile[k] : num(f, 'scale_profile_ppm');
  const ov = (live ? cum.overlap[k] : num(f, 'overlap_ratio')) * 100;
  const kinds = detail.shape_kinds;
  // CI / significance are for the full bar; during the animation only the cumulative value is shown.
  const sS = sig(f, 'scale_profile_ppm');
  const tierOf = (...ks: string[]): CardDef['tier'] =>
    ks.some((k) => kinds.includes(k)) ? 'confirmed' : ks.some((k) => detail.weak_kinds.includes(k)) ? 'weak' : 'none';
  const st = (s: ReturnType<typeof sig>, ...ks: string[]) => (live ? {} : { ci: s.ci, tier: tierOf(...ks) });
  // vector magnitudes (Tilt, Bow): asymmetric CI, Wald χ²(2) significance, direction ± or "불확실"
  const vec = (key: string, scale: number, ...ks: string[]) =>
    live ? {} : { ciRange: [num(f, `${key}_ci95_lo`) * scale, num(f, `${key}_ci95_hi`) * scale] as [number, number], tier: tierOf(...ks) };
  const dir = (key: string) =>
    f[`${key}_uncertain`] ? '방향 불확실' : `방향 ${fmt(num(f, key), 0)}° ± ${fmt(num(f, `${key}_ci95`), num(f, `${key}_ci95`) < 1 ? 1 : 0)}°`;
  const cards: CardDef[] = [
    { key: 'tilt', title: 'Tilt 경사', color: 'var(--c-tilt)', unit: 'µm/100층', value: tilt, ...vec('tilt_um_per_layer', 100, 'tilt'),
      sub: `${dir('tilt_dir_deg')} (0°=+MD) · W ${fmt(num(f, 'tilt_um_per_layer_wald'), 0)}`,
      hit: live ? tilt >= LAB.tilt_um_per_100 : kinds.includes('tilt') },
    { key: 'bow', title: 'Bow 휨', color: 'var(--c-bow)', unit: 'µm', value: bow, ...vec('bow_um', 1, 'bow'),
      sub: `중간층 처짐 · ${dir('bow_dir_deg')} · W ${fmt(num(f, 'bow_um_wald'), 1)}`,
      hit: live ? bow >= LAB.bow_um : kinds.includes('bow') },
    { key: 'parity', title: 'Parity 엇갈림 오차', color: 'var(--c-zigzag)', unit: 'µm', value: par,
      ...vec('parity_offset_error_um', 1, 'parity'),
      sub: detail.mode !== 'all' ? '전체 모드에서만 계산 (홀/짝 한쪽만으로는 정의 안 됨)'
        : `짝−홀 (설계 오프셋 제거 후) Δx ${fmt(num(f, 'parity_offset_error_x_um'), 2)} · Δy ${fmt(num(f, 'parity_offset_error_y_um'), 2)}`,
      hit: live ? par >= LAB.parity_offset_um : kinds.includes('parity') },
    { key: 'zigzag', title: 'Zigzag 엇갈림 드리프트', color: 'var(--c-zigzag)', unit: 'µm/100층', value: zz,
      ...vec('zigzag_um_per_100', 1, 'zigzag'),
      sub: live ? '애니메이션 중 미표시' : detail.mode !== 'all' ? '전체 모드에서만 계산'
        : `짝−홀 차의 층 방향 변화 · ${dir('zigzag_dir_deg')}`,
      hit: !live && kinds.includes('zigzag') },
    { key: 'scale', title: 'Scale-profile', color: 'var(--c-scale)', unit: 'ppm', value: sp, ...st(sS, 'waist', 'barrel'),
      sub: `${sp < 0 ? '호리병(−)' : '배럴(+)'} · t ${fmt(sS.t, 1)}`,
      hit: !live && (kinds.includes('waist') || kinds.includes('barrel')) },
    { key: 'overlap', title: 'Overlap', color: 'var(--accent)', unit: '%', value: ov,
      sub: '전 층 교집합 / 설계 면적', hit: ov < 99 },
    { key: 'bsi', title: 'BSI', color: 'var(--st-warning)', unit: '', value: detail.bsi ?? NaN,
      sub: '가중합 (TODO: Mahalanobis)', hit: (detail.bsi ?? 0) >= 1 },
  ];
  return (
    <div className="panel">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="panel-title">지수 카드</span>
        {live ? <span className="badge accent">누적 {detail.layers.layer_idx[k]}층까지</span>
          : <span className={`badge${detail.mode !== 'all' ? ' accent' : ''}`}>{detail.mode === 'odd' ? '홀수층만' : detail.mode === 'even' ? '짝수층만' : '전체'} {detail.layers.layer_idx.length}층</span>}
      </div>
      <div className="row" style={{ gap: 10 }}>
        <ShapeIcon kind={detail.shape_label === 'mixed' ? kinds[0] : detail.shape_label} size={44} />
        {detail.shape_label === 'mixed' && kinds.slice(1).map((kk) => <ShapeIcon key={kk} kind={kk} size={44} />)}
        <div>
          <div style={{ fontWeight: 700, fontSize: 15 }}>{shapeName(detail.shape_label, kinds)}</div>
          <div className="small muted">규칙 기반 형상 유형 라벨 (확정: |t|&gt;{LAB.t_min})</div>
          {detail.weak_kinds.length > 0 && (
            <div className="small" style={{ color: 'var(--muted)' }} title={`${LAB.t_weak} < |t| ≤ ${LAB.t_min}`}>
              약한 신호: {detail.weak_kinds.map((k) => SHAPE_KO[k] ?? k).join(', ')}
            </div>
          )}
        </div>
      </div>
      <div className="cards">
        {cards.map((c) => {
          const ns = c.tier === 'none';
          const weak = c.tier === 'weak';
          const d = c.key === 'overlap' ? 2 : c.key === 'scale' ? 0 : 2;
          const tip = weak ? `약한 신호: ${LAB.t_weak} < |t| ≤ ${LAB.t_min} (Tilt·Bow 는 같은 꼬리확률의 χ²(2) Wald) — 확정 라벨 아님` : ns ? `유의하지 않음 (|t| ≤ ${LAB.t_weak}) 또는 실무 하한 미만` : undefined;
          return (
            <div key={c.key} className={`card${c.hit ? ' hit' : ''}${ns ? ' ns' : ''}${weak ? ' weak' : ''}`}
              style={{ borderLeftColor: ns ? 'var(--border)' : c.color, ['--tier' as string]: c.color }} title={tip}>
              <div className="k"><span>{c.title}</span>{c.hit && <span style={{ color: c.color }}>●</span>}</div>
              <div className="v">
                {fmt(c.value, d)}
                <span className="u">{c.unit}</span>
              </div>
              {c.ciRange ? <div className="ci" title="95% CI (프로파일 우도)">95% CI [{fmt(c.ciRange[0], d)}, {fmt(c.ciRange[1], d)}]</div>
                : c.ci != null && isFinite(c.ci) && <div className="ci" title="95% CI (HAC)">± {fmt(c.ci, d)} (95%)</div>}
              <div className="s">{c.sub}{weak ? ' · 약한 신호' : ns ? ' · 유의하지 않음' : ''}</div>
            </div>
          );
        })}
      </div>
      <table className="kv">
        <tbody>
          <tr className={kinds.includes('twist') ? '' : 'muted'} title={detail.weak_kinds.includes('twist') ? '약한 신호' : undefined}>
            <td>Twist</td><td>{fmt(num(f, 'twist_urad_per_layer'), 3)} ± {fmt(sig(f, 'twist_urad_per_layer').ci, 3)} µrad/층</td>
          </tr>
          <tr><td>Periodicity</td><td>{fmt(num(f, 'period_amp_um'), 2)} µm @ {fmt(num(f, 'period_wavelength_mm'), 0)} mm</td></tr>
          <tr><td>Scale-drift</td><td>{fmt(num(f, 'scale_drift_ppm_per_layer'), 3)} ppm/층</td></tr>
          <tr><td>Anisotropy 기울기 · 프로파일</td><td>{fmt(num(f, 'anisotropy_drift_ppm_per_layer'), 3)} ppm/층 · {fmt(num(f, 'anisotropy_profile_ppm'), 0)} ppm</td></tr>
          <tr><td>Shear 기울기</td><td>{fmt(num(f, 'shear_drift_urad_per_layer'), 3)} µrad/층</td></tr>
          <tr title={detail.feature_notes.anisotropy_mean_ppm}><td>Anisotropy·Shear 평균</td><td className="muted">관측 불가 (캘리브레이션 전)</td></tr>
          <tr><td>Envelope RMS</td><td>{fmt(num(f, 'envelope_rms_um'), 2)} µm</td></tr>
          <tr><td>분해 잔차 RMS</td><td>{fmt(num(f, 'residual_rms_um'), 2)} µm</td></tr>
        </tbody>
      </table>
      <ParityDiff detail={detail} />
    </div>
  );
}

const DIFF_ROWS: [string, string, string, number, number][] = [
  ['tilt', 'Tilt', 'tilt_um_per_layer', 100, 2], ['bow', 'Bow', 'bow_um', 1, 2],
  ['waist_barrel', 'Scale-profile', 'scale_profile_ppm', 1, 0], ['twist', 'Twist', 'twist_urad_per_layer', 1, 3],
];
const DIFF_UNIT: Record<string, string> = { tilt: 'µm/100층', bow: 'µm', waist_barrel: 'ppm', twist: 'µrad/층' };

/** Even − odd layer differences (D2 §3): a one-sided defect (e.g. only even layers tilt) shows here. */
function ParityDiff({ detail }: { detail: BarDetail }) {
  const d = detail.diff;
  if (!d || d.tilt_um_per_layer == null) return null;
  const hits = String(d.kinds ?? '').split(',').filter(Boolean);
  return (
    <>
      <span className="panel-title" style={{ marginTop: 4 }}>홀/짝 분리 진단 (짝수층 − 홀수층)</span>
      <span className="panel-sub">한쪽 층만의 이상(예: 짝수층만 기울어짐 → 한쪽 인쇄·헤드 문제 의심). 확정 = 등가 |t|&gt;3 + 실무 하한{hits.length ? '' : ' · 현재 확정된 차이 없음'}</span>
      <table className="kv">
        <tbody>
          {DIFF_ROWS.map(([kind, title, key, scale, dg]) => (
            <tr key={kind} className={hits.includes(kind) ? 'diff-hit' : 'muted'}>
              <td>{title} 차</td>
              <td>{fmt(num(d, key) * scale, dg)} {DIFF_UNIT[kind]} · |t| {fmt(Math.abs(num(d, `${key}_t`)), 1)}{hits.includes(kind) ? ' · 확정' : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

// ---------------------------------------------------------------- layer detail (4-point 2D)

export function LayerDetail({ detail }: { detail: BarDetail }) {
  const sel = useUI((s) => s.selectedLayer);
  const hover = useUI((s) => s.hoverLayer);
  const k = sel ?? hover;
  const L = detail.layers;
  if (k == null || k >= L.layer_idx.length) {
    return (
      <div className="panel">
        <div className="panel-title">층 상세</div>
        <div className="small muted">3D 에서 층을 클릭하면 4점 변위와 분해 파라미터가 여기에 표시됩니다.</div>
      </div>
    );
  }
  const d = CORNERS.map((c) => [L.d[`${c}_x`][k], L.d[`${c}_y`][k]] as Pt);
  const maxD = Math.max(2, ...d.map(([x, y]) => Math.hypot(x, y)));
  const S = 70; // half box in px
  const arrowScale = (S * 0.55) / maxD;
  // design positions of the engine corners (pattern_nominal mapping), SVG y down
  const nom = detail.nominal;
  const pos: Pt[] = cornerArms(nom).map(([x, y]) => [(x / nom.a_um) * S, (-y / nom.b_um) * S]);
  const oc = L.outlier_corner[k];
  return (
    <div className="panel">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="panel-title">층 {L.layer_idx[k]} 상세</span>
        <span className="badge">{sel != null ? '선택' : '호버'}</span>
      </div>
      <svg viewBox="-165 -110 330 225" style={{ width: "100%", maxWidth: 300, alignSelf: 'center' }} role="img" aria-label="층 4점 변위 확대">
        <rect x={-S} y={-S} width={2 * S} height={2 * S} fill="none" stroke="#9AA3AF" strokeDasharray="4 3" />
        {pos.map(([x, y], i) => {
          const [dx, dy] = d[i];
          const ex = x + dx * arrowScale, ey = y - dy * arrowScale;
          return (
            <g key={i}>
              <circle cx={x} cy={y} r={3} fill="#9AA3AF" />
              <line x1={x} y1={y} x2={ex} y2={ey} stroke={i === oc ? '#6B7280' : CORNER_COLORS[i]} strokeWidth={2} />
              <circle cx={ex} cy={ey} r={4} fill={i === oc ? '#6B7280' : CORNER_COLORS[i]} />
              <text x={x + (x < 0 ? -6 : 6)} y={y + (y < 0 ? -8 : 14)} fontSize={10} textAnchor={x < 0 ? 'end' : 'start'} fill="#5B6470">
                {cornerLabel(nom, i)} ({fmt(dx, 1)}, {fmt(dy, 1)})
              </text>
            </g>
          );
        })}
        <text x={0} y={104} fontSize={9} textAnchor="middle" fill="#5B6470">화살표 = 변위 d_i (최대 {fmt(maxD, 1)} µm 기준 확대)</text>
      </svg>
      {oc >= 0 && <span className="badge suspect">측정의심: {cornerLabel(nom, oc)} 마크 오검출 → LOO 예측값으로 대체</span>}
      <table className="kv">
        <tbody>
          <tr><td>t_x, t_y</td><td>{fmt(L.tx[k], 2)}, {fmt(L.ty[k], 2)} µm</td></tr>
          <tr><td>θ 회전</td><td>{fmt(L.theta[k], 1)} µrad</td></tr>
          <tr><td>s_x, s_y 배율</td><td>{fmt(L.sx[k], 0)}, {fmt(L.sy[k], 0)} ppm</td></tr>
          <tr><td>γ 전단</td><td>{fmt(L.gamma[k], 1)} µrad</td></tr>
          <tr><td>잔차</td><td>{fmt(L.residual[k], 2)} µm</td></tr>
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------- 2D profiles (synced cursor)

function useChartRows(detail: BarDetail) {
  return useMemo(() => {
    const L = detail.layers;
    const z = L.layer_idx;
    const tfx = linfit(z, L.tx), tfy = linfit(z, L.ty);
    const s = L.sx.map((x, i) => (x + L.sy[i]) / 2);
    const sxs = movingAvg(L.sx, SMOOTH_WINDOW), sys = movingAvg(L.sy, SMOOTH_WINDOW), ths = movingAvg(L.theta, SMOOTH_WINDOW);
    const zc = (z[0] + z[z.length - 1]) / 2;
    const q = quadfit(z.map((v) => v - zc), s);
    return z.map((zz, i) => ({
      i, z: zz, tx: L.tx[i], ty: L.ty[i],
      txOdd: zz % 2 ? L.tx[i] : null, txEven: zz % 2 ? null : L.tx[i],
      tyOdd: zz % 2 ? L.ty[i] : null, tyEven: zz % 2 ? null : L.ty[i],
      txFit: tfx.intercept + tfx.slope * zz, tyFit: tfy.intercept + tfy.slope * zz,
      sx: sxs[i], sy: sys[i], sFit: q[0] + q[1] * (zz - zc) + q[2] * (zz - zc) ** 2, theta: ths[i],
    }));
  }, [detail]);
}

type Row = ReturnType<typeof useChartRows>[number];

function SyncedChart({ rows, title, sub, children, yLabel, right }: {
  rows: Row[]; title: string; sub: string; yLabel: string; right?: string; children: React.ReactNode;
}) {
  const hover = useUI((s) => s.hoverLayer);
  const set = useUI((s) => s.set);
  const hz = hover != null && rows[hover] ? rows[hover].z : null;
  return (
    <div className="panel">
      <span className="panel-title">{title}</span>
      <span className="panel-sub">{sub}</span>
      <div style={{ height: 200 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 6, right: right ? 4 : 12, bottom: 0, left: -8 }}
            onMouseMove={(e) => { const idx = e?.activeTooltipIndex; if (idx != null) set({ hoverLayer: Number(idx) }); }}
            onMouseLeave={() => set({ hoverLayer: null })}>
            <CartesianGrid stroke="#EEF0F3" />
            <XAxis dataKey="z" type="number" domain={['dataMin', 'dataMax']} tick={{ fontSize: 10 }} />
            <YAxis yAxisId="l" tick={{ fontSize: 10 }} width={46} label={{ value: yLabel, angle: -90, position: 'insideLeft', fontSize: 10, dx: 14 }} />
            {right && <YAxis yAxisId="r" orientation="right" tick={{ fontSize: 10 }} width={40} label={{ value: right, angle: 90, position: 'insideRight', fontSize: 10, dx: -6 }} />}
            <Tooltip content={() => null} />
            {children}
            {hz != null && <ReferenceLine yAxisId="l" x={hz} stroke="#1C1F24" strokeDasharray="3 3" />}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function Profiles({ detail }: { detail: BarDetail }) {
  const rows = useChartRows(detail);
  const hover = useUI((s) => s.hoverLayer);
  const r = hover != null ? rows[hover] : null;
  return (
    <>
      <SyncedChart rows={rows} title="중심 궤적 t(z)" yLabel="µm"
        sub={r ? `층 ${r.z} (${r.z % 2 ? '홀' : '짝'}): t_x ${fmt(r.tx, 2)} · t_y ${fmt(r.ty, 2)} µm` : 't_x(MD) 주황, t_y(CD) 보라 · ● 홀수층 ○ 짝수층 · 점선 = 1차 적합 (Tilt)'}>
        <Line yAxisId="l" dataKey="tx" stroke="#C25E00" strokeOpacity={0.25} dot={false} strokeWidth={1} isAnimationActive={false} name="t_x" />
        <Line yAxisId="l" dataKey="ty" stroke="#6B3FA0" strokeOpacity={0.25} dot={false} strokeWidth={1} isAnimationActive={false} name="t_y" />
        <Line yAxisId="l" dataKey="txOdd" stroke="none" dot={{ r: 1.4, fill: '#C25E00', strokeWidth: 0 }} isAnimationActive={false} connectNulls={false} />
        <Line yAxisId="l" dataKey="txEven" stroke="none" dot={{ r: 1.6, fill: '#FFFFFF', stroke: '#C25E00', strokeWidth: 0.8 }} isAnimationActive={false} connectNulls={false} />
        <Line yAxisId="l" dataKey="tyOdd" stroke="none" dot={{ r: 1.4, fill: '#6B3FA0', strokeWidth: 0 }} isAnimationActive={false} connectNulls={false} />
        <Line yAxisId="l" dataKey="tyEven" stroke="none" dot={{ r: 1.6, fill: '#FFFFFF', stroke: '#6B3FA0', strokeWidth: 0.8 }} isAnimationActive={false} connectNulls={false} />
        <Line yAxisId="l" dataKey="txFit" stroke="#C25E00" dot={false} strokeDasharray="5 3" strokeWidth={1.5} isAnimationActive={false} />
        <Line yAxisId="l" dataKey="tyFit" stroke="#6B3FA0" dot={false} strokeDasharray="5 3" strokeWidth={1.5} isAnimationActive={false} />
      </SyncedChart>
      <SyncedChart rows={rows} title="배율·회전 프로파일 s(z), θ(z)" yLabel="ppm" right="µrad"
        sub={r ? `층 ${r.z}: s_x ${fmt(r.sx, 0)} · s_y ${fmt(r.sy, 0)} ppm · θ ${fmt(r.theta, 0)} µrad` : `${SMOOTH_WINDOW}층 이동평균 · 점선 = s̄ 2차 적합 (호리병/배럴)`}>
        <Line yAxisId="l" dataKey="sx" stroke="#2E7D32" dot={false} strokeWidth={1.2} isAnimationActive={false} />
        <Line yAxisId="l" dataKey="sy" stroke="#86B98A" dot={false} strokeWidth={1.2} isAnimationActive={false} />
        <Line yAxisId="l" dataKey="sFit" stroke="#1B5E20" dot={false} strokeDasharray="5 3" strokeWidth={2} isAnimationActive={false} />
        <Line yAxisId="r" dataKey="theta" stroke="#1F5FBF" dot={false} strokeWidth={1} isAnimationActive={false} />
      </SyncedChart>
    </>
  );
}

// ---------------------------------------------------------------- top-view overlap

export function TopOverlap({ detail, exaggeration, stagger }: { detail: BarDetail; exaggeration: number; stagger?: boolean }) {
  const hover = useUI((s) => s.hoverLayer);
  const { a_um: a, b_um: b, parity_offset_um: po } = detail.nominal;
  const { plan, inter, step } = useMemo(() => {
    const plan = planCorners(detail.layers, cornerArms(detail.nominal), exaggeration, stagger ? po : null);
    let inter: Pt[] = plan[0];
    for (let k = 1; k < plan.length && inter.length; k++) inter = clipConvex(inter, plan[k]);
    return { plan, inter, step: Math.max(1, Math.floor(plan.length / 150)) };
  }, [detail, exaggeration, stagger, po]);
  // view box in µm (plan coords, y up → SVG y down)
  let m = Math.max(a, b);
  for (const q of plan) for (const [x, y] of q) m = Math.max(m, Math.abs(x), Math.abs(y));
  m *= 1.08;
  const path = (q: Pt[]) => q.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${-y}`).join(' ') + 'Z';
  const nominal = cornerArms(detail.nominal);
  const ratio = polyArea(inter) / (4 * a * b);
  return (
    <div className="panel">
      <span className="panel-title">상면 겹침 (×{exaggeration} 과장{stagger ? ' · 설계 홀짝 오프셋 실척' : ''})</span>
      <span className="panel-sub">반투명 = 각 층 · 진한 영역 = 전 층 교집합 (과장 좌표 {fmt(ratio * 100, 1)}%, 실제 Overlap {fmt(num(detail.features, 'overlap_ratio') * 100, 2)}%)</span>
      <svg viewBox={`${-m} ${-m} ${2 * m} ${2 * m}`} style={{ width: '100%', height: 200 }} role="img" aria-label="층 사각형 상면 겹침">
        {plan.filter((_, k) => k % step === 0).map((q, i) => (
          <path key={i} d={path(q)} fill="#1F5FBF" fillOpacity={0.012} stroke="#1F5FBF" strokeOpacity={0.08} strokeWidth={m / 400} />
        ))}
        {inter.length > 2 && <path d={path(inter)} fill="#1F5FBF" fillOpacity={0.35} stroke="#174A97" strokeWidth={m / 250} />}
        <path d={path(nominal)} fill="none" stroke="#9AA3AF" strokeDasharray={`${m / 60} ${m / 80}`} strokeWidth={m / 300} />
        {hover != null && plan[hover] && <path d={path(plan[hover])} fill="none" stroke="#1C1F24" strokeWidth={m / 150} />}
      </svg>
    </div>
  );
}
