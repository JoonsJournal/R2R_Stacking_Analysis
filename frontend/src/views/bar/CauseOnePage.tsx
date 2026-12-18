// 판 14 — 요인 폭포 한 장 (검토 S8-10 §3 · 시안 docs/v070/ui/S7b_그림_시안/G14_BarCause · rc9 첫 일): the factor waterfall window as
// one plate — the head's numbers (the grade change · the branch that used the margin · the main factor · the decisive point) →
// the waterfall large (its rows' checks are the 만약's — one value) → three panels: ① 결정 카메라 (the bar seen from above, the
// margin each corner used as bars L ↔ · W ↕ — the decisive one orange · the eight rates smallest first on the A line) · ② 만약
// (the chips taken out · two grade boxes · ○ → ● on the grade scale · the layer and the decisive point before → after · [이 설비 ×
// 모델 전체에서 ▸]) · ③ Datum 진단 (the first 20 layers' cloud · the three bases' final margin as dots on the grade scale, the
// standard one with its uncertainty) → the foot. Words and tables stay in [자세히 ▸] and the detail pane. No new reckoning —
// everything from the answers the panel already has (MarginCause · the what-if). Words from the terms (a 2판 window only).
import { rebaseStd } from './rebaseStd';
import { useEffect, type ReactNode } from 'react';
import type { BarDetail, FactorLevel, MarginCause } from '../../api';
import { fmt } from '../../lib/format';
import { gradeColor, type Grade } from '../../lib/grade';
import type { Cam } from '../../lib/cameraLines';
import { useWinWords } from '../../lib/winStore';
import { Cloud, useWhatIf, Waterfall } from './CausePanel';

type WD = ReturnType<typeof useWinWords>;
const ORANGE = '#fb923c', BLUE = '#60a5fa';

/** A grade box (grade colours). */
function GBox({ g, big = false, id }: { g: string | null | undefined; big?: boolean; id?: string }) {
  const s = big ? 52 : 34;
  return <span data-testid={id} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: s, height: s, borderRadius: 6, fontSize: big ? 30 : 20, fontWeight: 700, color: '#111', background: g ? gradeColor(g as Grade) : 'var(--stroke-2)' }}>{g ?? '–'}</span>;
}

/** A head number: the big value and its line under it. */
function HeadNum({ v, sub, color, id }: { v: ReactNode; sub: ReactNode; color?: string; id: string }) {
  return <div data-testid={id} style={{ minWidth: 0 }}><div style={{ fontSize: 30, lineHeight: 1.3, fontWeight: 700, color, whiteSpace: 'nowrap' }}>{v}</div><div style={{ color: 'var(--text-2)', fontSize: 14 }}>{sub}</div></div>;
}

/** A panel of the plate. */
function Plate({ title, extra, id, children }: { title: ReactNode; extra?: ReactNode; id: string; children: ReactNode }) {
  return (
    <div data-testid={id} style={{ border: '1px solid var(--stroke-1)', borderRadius: 10, padding: '14px 18px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ fontSize: 16, fontWeight: 600 }}>{title}{extra && <span style={{ marginLeft: 10, color: 'var(--status-warn)', fontSize: 14 }}>{extra}</span>}</div>
      {children}
    </div>);
}

/** The grade a value falls in on these thresholds — the dots' colour and the lines come from the same limits (검토 S8-12 G-1). */
export function gradeAt(v: number, lims: [Grade, number][]): Grade | null {
  return [...lims].sort((a, b) => b[1] - a[1]).find(([, t]) => v >= t)?.[0] ?? null;
}

/** The span of a few values on the grade scale: the values (± se) and the threshold just above · just below them when near
 *  (within 5 %p) — so 0.7 %p to the A line is seen (검토 S8-12 G-1 · G-2). */
export function spanOf3(ms: number[], se: number | null, lims: [Grade, number][]): [number, number] {
  const e = se ?? 0, mn = Math.min(...ms), mx = Math.max(...ms);
  let lo = mn - e, hi = mx + e;
  const above = lims.map(([, v]) => v).filter((v) => v > mx).sort((a, b) => a - b)[0];
  const below = lims.map(([, v]) => v).filter((v) => v <= mn).sort((a, b) => b - a)[0];
  if (above != null && above - hi < 5) hi = Math.max(hi, above);
  if (below != null && lo - below < 5) lo = Math.min(lo, below);
  const pad = Math.max(0.5, (hi - lo) * 0.12);
  return [lo - pad, hi + pad];
}

/** A grade scale (C · B · A thresholds) with points on it — the 만약's ○ → ● and the Datum's three dots share it. `top`: room over
 *  the bar for the words above the dots (검토 S8-12 G-7). */
function GradeScale({ limits, lo, hi, width = 360, children, height = 44, top = 0, lines = true }: { limits: [Grade, number][]; lo: number; hi: number; width?: number; height?: number; top?: number; lines?: boolean; children: (x: (v: number) => number, cy: number) => ReactNode }) {
  const P = 16, x = (v: number) => P + ((v - lo) / Math.max(1e-9, hi - lo)) * (width - 2 * P), cy = top + height / 2;
  return (
    <svg width="100%" height={top + height + 18} viewBox={`0 0 ${width} ${top + height + 18}`} style={{ maxWidth: width, display: 'block' }} role="img">
      <rect x={P} y={cy - 6} width={width - 2 * P} height={12} rx={6} fill="var(--stroke-1)" />
      {limits.map(([g, v]) => v >= lo && v <= hi && <g key={g} data-testid="g14-lim" data-g={g} data-x={x(v)}>{lines && <line x1={x(v)} x2={x(v)} y1={top + 4} y2={top + height - 4} stroke={gradeColor(g)} strokeDasharray="3 3" strokeWidth={1.5} />}<text x={x(v)} y={top + height + 14} fontSize={13} textAnchor="middle" fill="var(--text-2)">{g} {v}</text></g>)}
      {children(x, cy)}
    </svg>);
}

export function CauseOnePage({ detail, r, levels, focus, onFactor, drop, toggle, seed, cams, onWhole, onMore, trust }: {
  detail: BarDetail; r: MarginCause; levels: Record<string, FactorLevel>; focus: string | null; onFactor: (col: string) => void;
  drop: string[]; toggle: (k: string) => void; /** G-9: the main factor's 만약 on at the first open (once a bar) */ seed?: (k: string) => void; cams: Cam[]; onWhole?: (factors: string[]) => void; onMore: () => void; trust?: ReactNode;
}) {
  const wd = useWinWords();
  const { w, after } = useWhatIf(detail.uid, drop);
  const big = (p: number | null | undefined) => p != null && Math.abs(p) >= 0.05;
  const groups = (r.groups ?? []).filter((g) => big(g.pct_p)).sort((a, b) => (b.pct_p ?? 0) - (a.pct_p ?? 0));
  const used = groups.reduce((s, g) => s + Math.max(0, g.pct_p ?? 0), 0);
  const topG = groups[0], topF = [...r.factors].filter((f) => big(f.pct_p)).sort((a, b) => (b.pct_p ?? 0) - (a.pct_p ?? 0))[0];
  const from = r.drops[0]?.from ?? null, grade = r.grade ?? null;
  useEffect(() => { if (topF && seed) seed(topF.key); }, [topF?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const lims = (['A', 'B', 'C'] as Grade[]).map((g) => [g, r.limits[g as 'A']] as [Grade, number | null]).filter((x): x is [Grade, number] => x[1] != null);
  const nextUp = lims.filter(([, v]) => v > r.rate).sort((a, b) => a[1] - b[1])[0]; // (the threshold just above the decisive rate)
  const factorsOut = [...new Set([...drop.filter((k) => r.factors.some((f) => f.key === k)), ...groups.filter((g) => drop.includes(g.key)).flatMap((g) => r.factors.filter((f) => f.group === g.key).map((f) => f.key))])];
  const usualShown = !!topF?.group && r.factors.some((f) => f.group === topF.group && big(f.pct_p) && levels[f.key]?.eqm != null); // (G-5: the open group's usual ticks)
  const dropNames = drop.map((k) => r.factors.find((f) => f.key === k)?.name ?? groups.find((g) => g.key === k)?.name ?? k);
  return (
    <div className="cause-one-page" data-testid="g14" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* the head */}
      <div data-testid="g14-head" style={{ display: 'flex', gap: 36, alignItems: 'flex-end', flexWrap: 'wrap', paddingTop: 4 }}>{/* (not .row — its fixed height cut the two lines) */}
        <HeadNum id="g14-grade" v={from && grade && from !== grade ? `${from} → ${grade}` : grade ?? '–'} sub={r.kind === 'drop' ? wd('baro.g14.gradeSub', { n: r.layer }, `${r.layer} 층에서 — 최종 등급`) : wd('baro.g14.gradeSame', {}, '등급 변화 없음 — 마진을 가장 많이 쓴 층')} />
        {topG && <HeadNum id="g14-branch" v={`${topG.name} ${fmt(used > 0 ? (100 * (topG.pct_p ?? 0)) / used : 0, 0)} %`} sub={wd('baro.g14.branch', {}, '마진을 쓴 갈래')} />}
        {topF && <HeadNum id="g14-main" color={ORANGE} v={`${topF.name.replace(/\s*\(.*\)$/, '')} −${fmt(topF.pct_p ?? 0, 1)} %p`} sub={wd('baro.g14.main', { um: fmt(topF.um, 1) }, `주 요인 · ${fmt(topF.um, 1)} µm`)} />}
        <HeadNum id="g14-point" v={`${r.decisive.point} · ${r.decisive.lw}`} sub={wd('baro.g14.point', { r: fmt(r.rate, 1) }, `결정 점 — 마진율 ${fmt(r.rate, 1)} %`)} />
      </div>
      {/* the waterfall */}
      <Plate id="g14-wf" title={usualShown ? wd('baro.g14.wfT', {}, "마진이 어디서 쓰였나 — 설계 마진에서 요인마다 뺀 것 · 줄 앞의 □ 를 켜면 그 요인을 뺀 '만약' · 세로 금 = 이 설비 평소")
        : wd('baro.g14.wfT2', {}, "마진이 어디서 쓰였나 — 설계 마진에서 요인마다 뺀 것 · 줄 앞의 □ 를 켜면 그 요인을 뺀 '만약'")}>
        <Waterfall r={r} levels={levels} focus={focus} onFactor={onFactor} drop={drop} onDrop={toggle} openFirst={topF?.group ? [topF.group] : []}
          rateNote={nextUp && grade ? wd('baro.g14.gap', { g: grade, u: nextUp[0], p: fmt(nextUp[1] - r.rate, 1) }, `${grade} — ${nextUp[0]} 문턱까지 ${fmt(nextUp[1] - r.rate, 1)} %p`) : undefined} />
      </Plate>
      {/* the three panels */}
      <div data-testid="g14-panels" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: 16 }}>
        <CamPanel r={r} cams={cams} lims={lims} wd={wd} />
        <Plate id="g14-whatif" title={wd('baro.wf.title', {}, '만약 — 이 요인을 없애면')} extra={wd('baro.wf.assume', {}, '가정 — 실제 판정이 아님')}>
          {!drop.length ? <div style={{ color: 'var(--text-2)' }} data-testid="g14-whatif-none">{wd('baro.g14.wiNone', {}, '폭포의 줄 앞 □ 를 켜면 그 요인을 뺀 마진 · 등급')}</div> : <>
            <div className="row" style={{ gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              {dropNames.map((n) => <span key={n} className="chip" data-testid="g14-wi-chip" style={{ border: `1px solid ${BLUE}`, borderRadius: 14, padding: '4px 10px' }}>☑ {n}</span>)}
              {w && <><GBox g={w.final_grade_orig} id="g14-wi-from" /><span style={{ fontSize: 22, opacity: w.final_grade === w.final_grade_orig ? 0.35 : 1 }}>→</span><GBox g={w.final_grade} id="g14-wi-to" /></>}
            </div>
            {after && (() => { const a = r.rate, b = after.rate, lo = Math.min(a, b, ...lims.map(([, v]) => v)) - 3, hi = Math.max(a, b, 100);
              return <div data-testid="g14-wi-scale" data-before={a} data-after={b}><GradeScale limits={lims} lo={lo} hi={hi} top={18}>{(x, cy) => { const near = Math.abs(x(b) - x(a)) < 56, lw = a <= b; // (near: the lower one's word to its left, the higher one's to its right)
                return <>
                <line x1={x(a)} x2={x(b)} y1={cy} y2={cy} stroke={BLUE} strokeWidth={3} />
                <circle cx={x(a)} cy={cy} r={7} fill="var(--panel)" stroke="var(--text-1)" strokeWidth={2} /><circle cx={x(b)} cy={cy} r={7} fill={BLUE} />
                <text data-testid="g14-wi-a" x={x(a)} y={cy - 11} fontSize={13} textAnchor={near ? (lw ? 'end' : 'start') : 'middle'} fill="var(--text-1)">{fmt(a, 1)}</text>
                <text data-testid="g14-wi-b" x={x(b)} y={cy - 11} fontSize={13} fontWeight={700} textAnchor={near ? (lw ? 'start' : 'end') : 'middle'} fill="var(--text-1)">{fmt(b, 1)} %</text></>; }}</GradeScale></div>; })()}
            {after && <div data-testid="g14-wi-line">{wd('baro.g14.wiLine', { a: r.kind === 'drop' ? `${r.layer}` : '—', b: after.kind === 'drop' ? `${after.layer}` : wd('baro.wf.none', {}, '없음'), p: `${r.decisive.point} · ${r.decisive.lw}`, q: `${after.decisive.point} · ${after.decisive.lw}` },
              `등급이 바뀐 층 ${r.kind === 'drop' ? r.layer : '—'} → ${after.kind === 'drop' ? after.layer : '없음'} · 결정 점 ${r.decisive.point} · ${r.decisive.lw} → ${after.decisive.point} · ${after.decisive.lw}`)}</div>}
          </>}
          {onWhole && <div style={{ marginTop: 'auto' }}><button type="button" className="core-btn t-body" data-testid="g14-whole" disabled={!factorsOut.length} title={wd('baro.wf.wholeTip', {}, '이 bar 하나 → 설비 × 모델의 모든 bar')} onClick={() => onWhole(factorsOut)}>{wd('baro.wf.whole', {}, '이 설비 × 모델 전체에서 ▸')}</button></div>}
        </Plate>
        <DatumPanel r={r} lims={lims} wd={wd} />
      </div>
      {/* the foot */}
      <div className="row" data-testid="g14-foot" style={{ gap: 12, alignItems: 'center' }}>
        <b>{wd('baro.g11.trust', {}, '믿을 만한 정도')}</b>{trust}
        {r.datum_quality?.status === 'ok' && <span className="chip" style={{ border: '1px solid var(--stroke-2)', borderRadius: 14, padding: '4px 10px' }}>{wd('baro.g14.datumChip', { s: fmt(Math.max(r.datum_quality.sd_odd_um ?? 0, r.datum_quality.sd_even_um ?? 0), 1) }, `Datum 흩어짐 σ ${fmt(Math.max(r.datum_quality.sd_odd_um ?? 0, r.datum_quality.sd_even_um ?? 0), 1)} µm`)}</span>}
        <span style={{ marginLeft: 'auto' }} /><button type="button" className="core-btn t-body" data-testid="g14-more" onClick={onMore}>{wd('baro.g11.old', {}, '자세히 ▸')}</button>
      </div>
    </div>);
}

/** ① 결정 카메라 — the bar from above: each camera's corner, the margin it used along L (↔) and W (↕) as bars (longer = more used),
 *  the decisive one orange · beside it the eight rates smallest first on the A line · under it one line. */
function CamPanel({ r, cams, lims, wd }: { r: MarginCause; cams: Cam[]; lims: [Grade, number][]; wd: WD }) {
  const rates = r.rates ?? [];
  const A = lims.find(([g]) => g === 'A')?.[1] ?? 90;
  const usedOf = (ch: string, lw: 'L' | 'W') => { const x = rates.find((q) => q.point === ch && q.lw === lw); return x ? Math.max(0, 100 - x.pct) : 0; };
  const mU = Math.max(1e-9, ...rates.map((q) => 100 - q.pct));
  const xs = cams.map((c) => c.xy[0]), ys = cams.map((c) => c.xy[1]), sx = Math.max(1, ...xs.map(Math.abs)), sy = Math.max(1, ...ys.map(Math.abs));
  const S = 200, pad = 40, X = (v: number) => S / 2 + (v / sx) * (S / 2 - pad), Y = (v: number) => S / 2 - (v / sy) * (S / 2 - pad);
  const first = rates[0], second = rates[1];
  const lo = Math.min(A - 4, ...rates.map((q) => q.pct)) - 1, hi = 100;
  return (
    <Plate id="g14-cam" title={wd('baro.g14.camT', {}, '결정 카메라 — 가장 작은 마진율이 등급을 정함')}>
      <div className="row" style={{ gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <svg width={S} height={S} data-testid="g14-cam-top" role="img" aria-label={wd('baro.g14.camTop', {}, '위에서 본 bar — 막대 = 쓴 마진')}>
          <rect x={X(-sx)} y={Y(sy)} width={X(sx) - X(-sx)} height={Y(-sy) - Y(sy)} fill="none" stroke="var(--stroke-2)" strokeDasharray="4 3" />
          <text x={S / 2} y={S / 2 + 4} fontSize={12} textAnchor="middle" fill="var(--text-2)">{wd('baro.g14.camTopWord', {}, '위에서 본 bar')}</text>
          {cams.filter((c) => !c.off).map((c) => {
            const x = X(c.xy[0]), y = Y(c.xy[1]), dec = c.channel === r.decisive.point, col = dec ? ORANGE : 'var(--text-2)';
            const L = (usedOf(c.channel, 'L') / mU) * 34, Wd = (usedOf(c.channel, 'W') / mU) * 34, sxn = c.xy[0] >= 0 ? 1 : -1, syn = c.xy[1] >= 0 ? -1 : 1;
            return <g key={c.channel} data-testid="g14-cam-corner" data-ch={c.channel} data-dec={dec ? 1 : 0}>
              <title>{`${c.channel} · L ${fmt(100 - usedOf(c.channel, 'L'), 1)} % · W ${fmt(100 - usedOf(c.channel, 'W'), 1)} %`}</title>
              <rect x={sxn > 0 ? x : x - L} y={y - 4} width={Math.max(1, L)} height={8} fill={dec && r.decisive.lw === 'L' ? ORANGE : 'var(--stroke-2)'} />
              <rect x={x - 4} y={syn > 0 ? y : y - Wd} width={8} height={Math.max(1, Wd)} fill={dec && r.decisive.lw === 'W' ? ORANGE : 'var(--stroke-2)'} />
              <circle cx={x} cy={y} r={dec ? 9 : 6} fill={dec ? ORANGE : 'var(--panel)'} stroke={col} strokeWidth={2} />
              <text x={x} y={c.xy[1] >= 0 ? y + 24 : y - 14} fontSize={14} fontWeight={dec ? 700 : 400} textAnchor="middle" fill={dec ? ORANGE : 'var(--text-1)'}>{c.channel}</text>
            </g>; })}
        </svg>
        <div style={{ flex: 1, minWidth: 160 }} data-testid="g14-cam-rates" data-n={rates.length}>
          <div style={{ fontSize: 12, color: 'var(--text-2)', textAlign: 'right' }}>{wd('baro.g14.ratesT', {}, '마진율 % · 작은 것부터')}</div>
          <svg width="100%" height={rates.length * 22 + 22} viewBox={`0 0 220 ${rates.length * 22 + 22}`} role="img">
            {(() => { const x = (v: number) => 96 + ((v - lo) / (hi - lo)) * 116; return <>
              <line x1={x(A)} x2={x(A)} y1={2} y2={rates.length * 22 + 4} stroke={gradeColor('A')} strokeDasharray="3 3" /><text x={x(A)} y={rates.length * 22 + 18} fontSize={12} textAnchor="middle" fill="var(--text-2)">A {A}</text>
              {rates.map((q, i) => { const dec = i === 0; return <g key={`${q.point}${q.lw}`}>
                <text x={90} y={i * 22 + 16} fontSize={13} textAnchor="end" fontWeight={dec ? 700 : 400} fill={dec ? ORANGE : 'var(--text-2)'}>{`${q.point}·${q.lw} ${fmt(q.pct, 1)}`}</text>
                <line x1={96} x2={x(q.pct)} y1={i * 22 + 12} y2={i * 22 + 12} stroke={dec ? ORANGE : 'var(--stroke-2)'} strokeWidth={dec ? 3 : 1.5} /><circle cx={x(q.pct)} cy={i * 22 + 12} r={dec ? 6 : 4} fill={dec ? ORANGE : 'var(--text-2)'} /></g>; })}</>; })()}
          </svg>
        </div>
      </div>
      {first && <div data-testid="g14-cam-line">{wd('baro.g14.camLine', { p: `${first.point} · ${first.lw}`, a: fmt(first.pct, 1), q: second ? `${second.point} · ${second.lw}` : '—', b: second ? fmt(second.pct, 1) : '—', d: second ? fmt(second.pct - first.pct, 1) : '—' },
        `결정 점 ${first.point} · ${first.lw} ${fmt(first.pct, 1)} % · 둘째 ${second ? `${second.point} · ${second.lw} ${fmt(second.pct, 1)} %(차 ${fmt(second.pct - first.pct, 1)} %p)` : '—'}`)}</div>}
    </Plate>);
}

/** ③ Datum 진단 — the first 20 layers' cloud · the three bases' final margin as dots on the grade scale (the standard Datum with its
 *  uncertainty as a whisker) · one line: the same grade on all three, or not. */
function DatumPanel({ r, lims, wd }: { r: MarginCause; lims: [Grade, number][]; wd: WD }) {
  const rb = r.rebase;
  const rows = rb ? ([['std', wd('baro.g14.dStd', {}, '표준 Datum'), rebaseStd(rb)], ['mid', wd('baro.g14.dMid', {}, '21 ~ 40 층'), rb.mid], ['trend', wd('baro.g14.dTrend', {}, '추세 절편'), rb.trend]] as const)
    .map(([k, n, b]) => ({ k, n, m: b?.final_margin ?? null, g: b?.final_grade ?? null })) : [];
  const ms = rows.map((x) => x.m).filter((v): v is number => v != null), se = r.datum_quality?.datum_se_pp ?? null;
  const gs = [...new Set(rows.map((x) => x.g).filter(Boolean))];
  const [lo, hi] = ms.length ? spanOf3(ms, se, lims) : [0, 100];
  return (
    <Plate id="g14-datum" title={wd('baro.g14.dT', {}, 'Datum 진단 — 기준을 바꿔도 같은가')}>
      <div className="row" style={{ gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        {r.cloud && <div data-testid="g14-cloud" data-n={r.cloud.points.length}><Cloud c={r.cloud} split /><div style={{ fontSize: 12, color: 'var(--text-2)', maxWidth: 210 }}>{r.cloud.points.length ? wd('baro.g14.cloudLg', {}, '처음 20 층의 자리 — 홀 · 짝 따로, 각 Datum(✕)을 가운데로') : wd('baro.g14.cloudNone', {}, '층 점 없음')}</div></div>}
        {ms.length > 0 && <div style={{ flex: 1, minWidth: 200 }} data-testid="g14-bases" data-n={ms.length}>
          {rows.map((x, i) => <div key={x.k} className="row" style={{ gap: 8, alignItems: 'center' }}>
            <span style={{ width: 150, textAlign: 'right', whiteSpace: 'nowrap', fontWeight: i === 0 ? 700 : 400 }}>{x.n} <span style={{ color: 'var(--text-2)', fontWeight: 400 }}>{x.m == null ? '—' : `${fmt(x.m, 1)} %`}</span></span>
            {x.m != null && <GradeScale limits={i === rows.length - 1 ? lims : []} lines={false} lo={lo} hi={hi} width={240} height={28}>{(X, cy) => { const g = gradeAt(x.m!, lims);
              return <>
              {lims.filter(([, v]) => v >= lo && v <= hi).map(([gg, v]) => <line key={gg} data-testid="g14-base-lim" data-g={gg} data-x={X(v)} x1={X(v)} x2={X(v)} y1={cy - 12} y2={cy + 12} stroke={gradeColor(gg)} strokeDasharray="3 3" strokeWidth={1.5} />)}
              {i === 0 && se != null && <g data-testid="g14-se" data-x1={X(x.m! - se)} data-x2={X(x.m! + se)}><line x1={X(x.m! - se)} x2={X(x.m! + se)} y1={cy} y2={cy} stroke="var(--text-1)" strokeWidth={2} />
                <line x1={X(x.m! - se)} x2={X(x.m! - se)} y1={cy - 5} y2={cy + 5} stroke="var(--text-1)" strokeWidth={2} /><line x1={X(x.m! + se)} x2={X(x.m! + se)} y1={cy - 5} y2={cy + 5} stroke="var(--text-1)" strokeWidth={2} /></g>}
              <circle data-testid="g14-base-dot" data-x={X(x.m!)} data-v={x.m!} data-g={g ?? ''} cx={X(x.m!)} cy={cy} r={6} fill={g ? gradeColor(g) : 'var(--text-2)'} stroke="var(--panel)" strokeWidth={1.5} /></>; }}</GradeScale>}
          </div>)}
          {se != null && <div style={{ fontSize: 12, color: 'var(--text-2)', textAlign: 'right' }}>{wd('baro.g14.seLg', { p: fmt(se, 2) }, `수염 = Datum 불확도 ± ${fmt(se, 2)} %p`)}</div>}
        </div>}
      </div>
      <div data-testid="g14-datum-line">{gs.length === 1 ? wd('baro.g14.dSame', { g: gs[0]! }, `세 기준 모두 ${gs[0]} — Datum 을 다시 잡아도 등급 그대로`)
        : gs.length > 1 ? wd('baro.g14.dDiff', { g: gs.join(' · ') }, `기준에 따라 등급이 다름(${gs.join(' · ')}) — Datum 을 의심`) : wd('baro.g14.dNone', {}, 'Datum 다시 잡기의 답 없음')}</div>
    </Plate>);
}
