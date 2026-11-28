// ④ 설명 사슬 (PLAN bar 2.1, X1): whatever is chosen — an event or grade change on the trend rail, a trend segment,
// an index card — is explained in the same five steps (GET /bars/u/{uid}/chain), each foldable, with a conclusion:
// ① FP 점 the cameras' change (a map of arrows, a camera opens its FP window) and the pattern · ② 층 the layer
// components' change (a component draws the 3D with it alone, X2) · ③ bar 형상 the segment / index / event / factors
// · ④ 마진 · ⑤ 등급 (a grade-change layer selects it).
import type React from 'react';
import { api, type BarDetail, type ChainCam, type ExplainChain } from '../../api';
import { LoadState } from '../../components/LoadState';
import { useAsync } from '../../hooks';
import { type Component, COMPONENT_KO } from '../../lib/components';
import { fmt } from '../../lib/format';
import { openFp } from '../../lib/fpWindows';
import { L } from '../../lib/labels';
import { PATTERN_KO } from '../../lib/marks';
import { useBarDataset, useBarSet, useBarUI } from '../../lib/barHost';
import { useWinHosted } from '../../lib/winOpt';

type Ask = { of: 'event' | 'grade' | 'segment' | 'index'; layer?: number; metric?: string; k0?: number; k1?: number; index?: string };

/** What the chain explains now: a point chosen on the rail, else the chosen segment, else the open index card. */
function useChainAsk(): Ask | null {
  const explain = useBarUI('explain'); // (6단계 설명 사슬: the group's in a 2판 window — layer numbers, as rc8's)
  const seg = useBarUI('selSeg');
  const card = useBarUI('storyIndex');
  if (explain) return explain;
  if (seg) return { of: 'segment', metric: seg.metric, k0: seg.k0, k1: seg.k1 };
  if (card) return { of: 'index', index: card };
  return null;
}

const LAYER_ROWS: [string, string, Component][] = [
  ['translation_md', '이동 MD', 'translation'], ['translation_cd', '이동 CD', 'translation'], ['scale_x', '간격 Δx', 'scale'],
  ['scale_y', '간격 Δy', 'scale'], ['rotation', '회전 R', 'rotation'], ['shear', '전단 S', 'shear'], ['local', '국부 (카메라 RMS)', 'residual'],
];
const VALUE_KO: Record<string, [string, string]> = {
  tilt_um_per_layer: ['경사 (Tilt)', 'µm/층'], tilt_dir_deg: ['경사 방향', '°'], bow_um: ['휨 (Bow)', 'µm'], zigzag_drift_um_per_100: ['엇갈림 드리프트', 'µm/100층'],
  scale_profile_um: ['간격 프로파일', 'µm'], twist_um_per_layer: ['비틀림 (Twist)', 'µm/층'], overlap_loss_um: ['겹침 손실', 'µm'], bsi: ['BSI', ''],
};
const COMP_COL: Record<Component, string | null> = { translation: 't', scale: 's', rotation: 'theta', shear: 'theta', residual: null }; // X1 → the profile column
const OF_KO = { event: '사건', grade: '등급 변화', segment: '추세 구간', index: '지수 카드' };

export function ChainPanel({ detail, onCam, head }: { detail: BarDetail; /** (a 2판 window: a camera opens the group's FP chart window) */ onCam?: (cam: string) => void; /** (a 2판 window: a word after the title — U-140's '엔진 기준') */ head?: React.ReactNode }) {
  const ask = useChainAsk();
  const set = useBarSet();
  const ds = useBarDataset();
  const [r, err, , retry] = useAsync(() => (ask ? api.chain(detail.uid, ask, ds) : Promise.resolve(null)),
    [detail.uid, ask?.of, ask?.layer, ask?.metric, ask?.k0, ask?.k1, ask?.index, ds]);
  if (!ask) return null;
  const go = (layer: number) => { const i = detail.layers.layer_idx.indexOf(layer); if (i >= 0) set({ selectedLayer: i }); };
  return (
    <div className="panel chain" data-testid="chain" data-of={ask.of}>
      <div className="row">
        <span className="panel-title">설명 사슬 — {OF_KO[ask.of]}{r ? ` · ${r.focus[0] === r.focus[1] ? `${r.focus[0]}층` : `${r.focus[0]}~${r.focus[1]}층`}` : ''}</span>{head}
        {ask.of !== 'segment' && ask.of !== 'index' && (
          <button type="button" className="btn sm" style={{ marginLeft: 'auto' }} aria-label="설명 닫기" onClick={() => set({ explain: null })}>✕</button>)}
      </div>
      {!r ? <LoadState err={err} onRetry={retry} compact /> : <Steps r={r} go={go} onCam={onCam} />}
    </div>
  );
}

function Steps({ r, go, onCam }: { r: ExplainChain; go: (layer: number) => void; onCam?: (cam: string) => void }) {
  const set = useBarSet();
  const [fp, layer, shape, margin, grade] = r.steps;
  const sg = (v: number | null | undefined, d = 2) => (v == null ? '–' : `${v >= 0 ? '+' : ''}${fmt(v, d)}`);
  const max = Math.max(1e-9, ...LAYER_ROWS.map(([k]) => Math.abs(layer.values[k] ?? 0)));
  return (
    <>
      <div className="small chain-conclusion" data-testid="chain-conclusion">{r.conclusion}</div>
      {r.window.before && r.window.after && (
        <div className="small muted">비교: {r.window.before[0]}~{r.window.before[1]}층 평균 → {r.window.after[0]}~{r.window.after[1]}층 평균</div>)}
      <details open className="chain-step" data-testid="chain-step-fp">
        <summary>{fp.title} — {fp.line}</summary>
        <CamMap cams={fp.cams} main={fp.main_cam} />
        <div className="row small" style={{ gap: 4, flexWrap: 'wrap' }}>
          {fp.cams.map((c) => (
            <button key={c.cam} type="button" className={`chip${c.cam === fp.main_cam ? ' on' : ''}`} data-testid="chain-cam" title="FP 차트 창 열기"
              onClick={() => (onCam ? onCam(c.cam) : openFp(c.cam))}>{c.cam} {sg(c.dx_um)} · {sg(c.dy_um)} µm</button>))}
        </div>
      </details>
      <details open className="chain-step" data-testid="chain-step-layer">
        <summary>{layer.title} — 성분별 변화량 (µm)</summary>
        {LAYER_ROWS.map(([k, label, comp]) => {
          const v = layer.values[k];
          return (
            <div key={k} className="row small chain-bar" data-testid="chain-comp" data-key={k} style={{ cursor: 'pointer' }}
              title={`3D 를 ${COMPONENT_KO[comp]} 만으로 그리기 · 그 프로파일 칸 강조`} onClick={() => set({ comp3d: [comp], focusCol: COMP_COL[comp] })}>
              <span style={{ width: 96 }}>{label}</span>
              <span className="chain-track"><span style={{ width: `${(Math.abs(v ?? 0) / max) * 100}%`, background: (v ?? 0) >= 0 ? '#C2410C' : '#1F5FBF' }} /></span>
              <span style={{ width: 56, textAlign: 'right' }}>{sg(v)}</span>
            </div>
          );
        })}
      </details>
      <details open className="chain-step" data-testid="chain-step-shape">
        <summary>{shape.title}</summary>
        {shape.segment && (
          <div className="small">{L(shape.segment.metric)} {shape.segment.k_start}~{shape.segment.k_end}층 · {sg(shape.segment.slope_um_per_100)} µm/100층 · 변화 {sg(shape.segment.delta_um)} µm
            {shape.segment.index_share != null && ` · 지수 몫 ${fmt(shape.segment.index_share, 0)} %`} · {PATTERN_KO[shape.segment.pattern] ?? shape.segment.pattern}</div>)}
        {shape.event && <div className="small">{shape.event.kind === 'step' ? '계단' : shape.event.kind === 'kink' ? '꺾임' : '튐'} · {L(shape.event.signal)} {fmt(shape.event.size, 2)}</div>}
        {shape.starts?.map((s, i) => <div key={i} className="small">이 층에서 시작: {L(s.metric)} {s.k_start}~{s.k_end}층 {sg(s.slope_um_per_100)} µm/100층</div>)}
        {shape.values && Object.entries(shape.values).map(([k, v]) => <div key={k} className="small">{VALUE_KO[k]?.[0] ?? k} {fmt(v, 3)} {VALUE_KO[k]?.[1] ?? ''}</div>)}
        {shape.segments && (shape.segments.length ? shape.segments.map((s, i) => (
          <div key={i} className="small">{L(s.metric)} {s.k_start}~{s.k_end}층 {sg(s.slope_um_per_100)} µm/100층</div>
        )) : <div className="small muted">추세 구간 없음</div>)}
        {shape.factors?.map((f) => <div key={f.key} className="small">{f.name} {fmt(f.contrib_um, 2)} µm{f.pct_p != null ? ` · ${fmt(f.pct_p, 1)} %p` : ''}</div>)}
        {shape.component && (
          <button type="button" className="btn sm" data-testid="chain-comp3d" onClick={() => set({ comp3d: [shape.component as Component] })}>
            3D 를 {COMPONENT_KO[shape.component as Component]} 으로 보기</button>)}
      </details>
      <details open className="chain-step" data-testid="chain-step-margin">
        <summary>{margin.title}</summary>
        {!margin.available ? <div className="small muted">{margin.note}</div> : (
          <div className="small">MARGIN {fmt(margin.before ?? NaN, 1)} → {fmt(margin.after ?? NaN, 1)} %{margin.used_pp != null && ` · 소모 ${fmt(margin.used_pp, 1)} %p`}
            {margin.segment_pp != null && ` (구간 ${fmt(Math.abs(margin.segment_pp), 1)} %p)`}</div>)}
      </details>
      <details open className="chain-step" data-testid="chain-step-grade">
        <summary>{grade.title}</summary>
        {!grade.available ? <div className="small muted">{grade.note}</div> : (
          <div className="row small" style={{ gap: 4, flexWrap: 'wrap' }}>
            최종 {grade.final ?? '–'}
            {grade.changes?.map((c) => <button key={c.layer} type="button" className="btn sm" data-testid="chain-grade-layer" onClick={() => go(c.layer)}>{c.layer}층 → {c.to}</button>)}
            {!grade.changes?.length && <span className="muted">이 범위에 등급 변화 없음</span>}
          </div>)}
      </details>
    </>
  );
}

/** ① the cameras' change as arrows at their design places (ξ, η: corners ±1, middle cameras between). */
function CamMap({ cams, main }: { cams: ChainCam[]; main: string | null }) {
  // (6단계 걸음 12 — S6-9 §3: a 2판 window draws the map at 240 px — twice the room, the arrows twice as long, its words
  // 12 px (drawn, not magnified) · the old frame as it was: 120 px · 8 px)
  const hosted = useWinHosted();
  const S = hosted ? 240 : 120, pad = hosted ? 40 : 22, half = (S - 2 * pad) / 2, fs = hosted ? 12 : 8, reach = hosted ? 34 : 18;
  const fallback: [number, number][] = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  const at = (c: ChainCam, i: number): [number, number] => {
    const [x, y] = c.xi && c.xi[0] != null && c.xi[1] != null ? [c.xi[0], c.xi[1]] : fallback[i] ?? [0, 0];
    return [S / 2 + x * half, S / 2 - y * half];
  };
  const m = Math.max(1e-9, ...cams.map((c) => Math.hypot(c.dx_um ?? 0, c.dy_um ?? 0)));
  const k = reach / m;
  return (
    <svg width={S} height={S} data-testid="chain-cam-map" data-n={cams.length} role="img" aria-label="카메라 변위 지도">
      <rect x={pad} y={pad} width={S - 2 * pad} height={S - 2 * pad} fill="none" stroke="var(--border)" strokeDasharray="3 2" />
      {cams.map((c, i) => {
        const [x, y] = at(c, i);
        const dx = (c.dx_um ?? 0) * k, dy = -(c.dy_um ?? 0) * k;
        const col = c.cam === main ? '#C2410C' : '#5B6470';
        return (
          <g key={c.cam}>
            <circle cx={x} cy={y} r={2.5} fill={col} />
            <line x1={x} y1={y} x2={x + dx} y2={y + dy} stroke={col} strokeWidth={2} markerEnd="url(#chain-arrow)" />
            <text x={x} y={y < S / 2 ? y - fs * 0.75 : y + fs * 1.5} fontSize={fs} textAnchor="middle" fill={col}>{c.cam}</text>
          </g>
        );
      })}
      <defs><marker id="chain-arrow" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L6 3 L0 6 z" fill="context-stroke" /></marker></defs>
    </svg>
  );
}
