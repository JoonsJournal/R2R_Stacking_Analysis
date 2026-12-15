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
import { barLimits, gradeColor, type Grade } from '../../lib/grade';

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
      {!r ? <LoadState err={err} onRetry={retry} compact /> : <Steps r={r} go={go} onCam={onCam} limits={barLimits(detail.margin)} />}
    </div>
  );
}

function Steps({ r, go, onCam, limits }: { r: ExplainChain; go: (layer: number) => void; onCam?: (cam: string) => void; limits?: [number, number, number] | null }) {
  const set = useBarSet();
  const pic = useWinHosted(); // (검토 S8-9a Q-4: a 2판 window draws ③ ④ ⑤ as pictures — the old frame's words as they were)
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
        <CamMap cams={fp.cams} main={fp.main_cam} onCam={pic ? onCam : undefined} />
        {pic ? (() => { const m = fp.cams.find((c) => c.cam === fp.main_cam); return m ? <div className="t-body" data-testid="chain-cam-main">{m.cam} {sg(m.dx_um)} · {sg(m.dy_um)} µm</div> : null; })() : <div className="row small" style={{ gap: 4, flexWrap: 'wrap' }}>
          {fp.cams.map((c) => (
            <button key={c.cam} type="button" className={`chip${c.cam === fp.main_cam ? ' on' : ''}`} data-testid="chain-cam" title="FP 차트 창 열기"
              onClick={() => (onCam ? onCam(c.cam) : openFp(c.cam))}>{c.cam} {sg(c.dx_um)} · {sg(c.dy_um)} µm</button>))}
        </div>}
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
        {shape.values && (pic && shape.factors?.length ? null : Object.entries(shape.values).map(([k, v]) => <div key={k} className="small">{VALUE_KO[k]?.[0] ?? k} {fmt(v, 3)} {VALUE_KO[k]?.[1] ?? ''}</div>))}
        {shape.segments && (shape.segments.length ? shape.segments.map((s, i) => (
          <div key={i} className="small">{L(s.metric)} {s.k_start}~{s.k_end}층 {sg(s.slope_um_per_100)} µm/100층</div>
        )) : <div className="small muted">추세 구간 없음</div>)}
        {pic && shape.factors?.length ? <FactorBars fs={shape.factors} /> : shape.factors?.map((f) => <div key={f.key} className="small">{f.name} {fmt(f.contrib_um, 2)} µm{f.pct_p != null ? ` · ${fmt(f.pct_p, 1)} %p` : ''}</div>)}
        {shape.component && (
          <button type="button" className="btn sm" data-testid="chain-comp3d" onClick={() => set({ comp3d: [shape.component as Component] })}>
            3D 를 {COMPONENT_KO[shape.component as Component]} 으로 보기</button>)}
      </details>
      <details open className="chain-step" data-testid="chain-step-margin">
        <summary>{margin.title}</summary>
        {!margin.available ? <div className="small muted">{margin.note}</div> : pic && margin.before != null && margin.after != null ? <MarginBand a={margin.before} b={margin.after} used={margin.used_pp ?? null} limits={limits ?? null} /> : (
          <div className="small">MARGIN {fmt(margin.before ?? NaN, 1)} → {fmt(margin.after ?? NaN, 1)} %{margin.used_pp != null && ` · 소모 ${fmt(margin.used_pp, 1)} %p`}
            {margin.segment_pp != null && ` (구간 ${fmt(Math.abs(margin.segment_pp), 1)} %p)`}</div>)}
      </details>
      <details open className="chain-step" data-testid="chain-step-grade">
        <summary>{grade.title}</summary>
        {!grade.available ? <div className="small muted">{grade.note}</div> : pic ? <GradeBoxes final={grade.final ?? null} changes={grade.changes ?? []} go={go} /> : (
          <div className="row small" style={{ gap: 4, flexWrap: 'wrap' }}>
            최종 {grade.final ?? '–'}
            {grade.changes?.map((c) => <button key={c.layer} type="button" className="btn sm" data-testid="chain-grade-layer" onClick={() => go(c.layer)}>{c.layer}층 → {c.to}</button>)}
            {!grade.changes?.length && <span className="muted">이 범위에 등급 변화 없음</span>}
          </div>)}
      </details>
    </>
  );
}

/** 검토 S8-9a Q-4 ③: the factors as bars — length = %p (their share of the margin), µm at the end · the largest three · the main
 *  one marked. */
function FactorBars({ fs }: { fs: NonNullable<ExplainChain['steps'][2]['factors']> }) {
  const top = [...fs].sort((a, b) => Math.abs(b.pct_p ?? 0) - Math.abs(a.pct_p ?? 0)).slice(0, 3), m = Math.max(1e-9, ...top.map((f) => Math.abs(f.pct_p ?? 0)));
  return (
    <div data-testid="chain-factor-bars" data-n={top.length} style={{ display: 'flex', flexDirection: 'column', gap: 4, margin: '4px 0' }}>
      {top.map((f, i) => (
        <div key={f.key} className="t-body" title={`${f.name} ${fmt(f.contrib_um, 2)} µm · ${fmt(f.pct_p ?? 0, 1)} %p`}>
          <div className="row" style={{ gap: 8, alignItems: 'baseline' }}>
            <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: i === 0 ? 700 : 400 }}>{i === 0 ? '◆ ' : ''}{f.name}</span>
            <span style={{ whiteSpace: 'nowrap' }}>{fmt(f.pct_p ?? 0, 1)} %p · {fmt(f.contrib_um, 1)} µm</span></div>
          <div style={{ height: 12, background: 'var(--stroke-1)', borderRadius: 2 }}><div data-testid="chain-factor-bar" style={{ height: '100%', width: `${(Math.abs(f.pct_p ?? 0) / m) * 100}%`, background: (f.pct_p ?? 0) >= 0 ? '#C2410C' : '#2E7D32', borderRadius: 2 }} /></div>
        </div>))}
    </div>);
}

/** 검토 S8-9a Q-4 ④: MARGIN before → after on the grade thresholds' scale (A · B · C) — ○ before · ● after · an arrow; the threshold
 *  crossed shows. */
function MarginBand({ a, b, used, limits }: { a: number; b: number; used: number | null; limits: [number, number, number] | null }) {
  const W = 320, H = 58, P = 16, // (S8-10 §2-3: drawn at the cell's own width — not scaled down, so the words keep their size ·: the thresholds' words at tick size · the band taller)
    lims = limits ? ([['A', limits[0]], ['B', limits[1]], ['C', limits[2]]] as [Grade, number][]).filter(([, v]) => Number.isFinite(v)) : [];
  const lo = Math.min(a, b, ...lims.map(([, v]) => v)) - 3, hi = Math.max(a, b, 100) + 1, x = (v: number) => P + ((v - lo) / (hi - lo)) * (W - 2 * P);
  const crossed = lims.filter(([, v]) => (a - v) * (b - v) < 0).map(([g]) => g);
  return (
    <div data-testid="chain-margin-band" data-before={a} data-after={b} data-crossed={crossed.join(',')}>
      <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" style={{ maxWidth: W, display: 'block' }} role="img" aria-label={`MARGIN ${fmt(a, 1)} → ${fmt(b, 1)} %`}>
        <line x1={P} x2={W - P} y1={22} y2={22} stroke="var(--stroke-2)" strokeWidth={10} strokeLinecap="round" />
        {lims.map(([g, v]) => <g key={g}><line x1={x(v)} x2={x(v)} y1={10} y2={34} stroke={gradeColor(g)} strokeWidth={2} /><text x={x(v)} y={52} fontSize={13} fontWeight={600} textAnchor="middle" fill="var(--text-2)">{g} {v}</text></g>)}
        <line x1={x(a)} x2={x(b) + (b < a ? 7 : -7)} y1={22} y2={22} stroke="var(--text-1)" strokeWidth={2} markerEnd="url(#chain-arrow2)" />
        <circle data-testid="chain-margin-before" cx={x(a)} cy={22} r={6} fill="var(--panel)" stroke="var(--text-1)" strokeWidth={2} />
        <circle data-testid="chain-margin-after" cx={x(b)} cy={22} r={6} fill="var(--text-1)" />
        <defs><marker id="chain-arrow2" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L6 3 L0 6 z" fill="context-stroke" /></marker></defs>
      </svg>
      <div className="t-body">MARGIN {fmt(a, 1)} → <b>{fmt(b, 1)} %</b>{used != null ? ` · ${fmt(used, 1)} %p` : ''}{crossed.length ? ` · ${crossed.join(' · ')} 문턱 넘음` : ''}</div>
    </div>);
}

/** 검토 S8-9a Q-4 ⑤: the grade as boxes — the grade before the first change → the final one (grade colours) · the layer. */
function GradeBoxes({ final, changes, go }: { final: string | null; changes: { layer: number; to: string; from?: string }[]; go: (layer: number) => void }) {
  const first = changes[0], from = first?.from ?? null; // (the server's grade before the first change — none from an older server: a blank box)
  const box = (g: string | null | undefined, id: string) => <span data-testid={id} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 32, height: 32, borderRadius: 4, fontSize: 20, fontWeight: 700, color: '#fff', background: g ? gradeColor(g as Grade) : 'var(--stroke-2)' }}>{g ?? '–'}</span>;
  return (
    <div className="row t-body" data-testid="chain-grade-boxes" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      {changes.length ? <>{box(from, 'chain-grade-from')}<span style={{ fontSize: 20 }}>→</span>{box(final, 'chain-grade-to')}
        {changes.map((c) => <button key={c.layer} type="button" className="btn sm" data-testid="chain-grade-layer" onClick={() => go(c.layer)}>{c.layer} 층</button>)}</>
        : <>{box(final, 'chain-grade-to')}<span className="muted">이 범위에 등급 변화 없음</span></>}
    </div>);
}

/** ① the cameras' change as arrows at their design places (ξ, η: corners ±1, middle cameras between). */
function CamMap({ cams, main, onCam }: { cams: ChainCam[]; main: string | null; /** (S8-9a Q-4 ①: the chips' place — a camera pressed opens its FP chart) */ onCam?: (cam: string) => void }) {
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
          <g key={c.cam} style={onCam ? { cursor: 'pointer' } : undefined} onClick={onCam ? () => onCam(c.cam) : undefined}>
            <title>{`${c.cam} ${(c.dx_um ?? 0) >= 0 ? '+' : ''}${fmt(c.dx_um ?? 0, 2)} · ${(c.dy_um ?? 0) >= 0 ? '+' : ''}${fmt(c.dy_um ?? 0, 2)} µm${onCam ? ' — 누르면 FP 차트' : ''}`}</title>
            {onCam && <circle cx={x} cy={y} r={12} fill="transparent" />}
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
