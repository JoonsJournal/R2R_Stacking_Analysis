// ② 설비 비교 (PLAN 3.3 · 5.8, G1 · G2 · G4 · G7 · D2): the equipments compared on the final MARGIN after the model mix —
// the summary line (variance shares, the factors that use the margin, the problem equipments), [순위 | 깔때기]:
// the effect ± CI per equipment coloured 문제 · 보통 · 우수 (FDR 5 %), 표본 적음 faint (the value ± CI, not judged),
// 자료 부족 without a value (A-3: the two sample levels, app/display.json compare_levels) or the B/C-or-worse ratio against the
// bar count with its limits; the model × equipment grid of the adjusted MARGIN; a click on an equipment opens its
// diagnosis (factor profile against all, variance within it, decisive cameras, conclusion) with [③ 에서 이 설비 보기].
// RC5 6.5 the layout: the summary line, then the grid wide (CompareGrid) with the effect ranking under it, the
// diagnosis on the right.
import { useEffect, useState } from 'react';
import { visit } from '../../lib/recent';
import { api, type CompareEquip, type CompareResult, type EquipTrend } from '../../api';
import { FragmentLine } from '../../components/FragmentLine';
import { EarlyLine, TopFactors } from '../../components/AnalysisLines';
import { LoadState } from '../../components/LoadState';
import { useAsync } from '../../hooks';
import { fmt } from '../../lib/format';
import { useAppNav } from '../../lib/nav';
import { useSessionState } from '../../lib/viewState';
import { CompareGrid } from './CompareGrid';
import { useWinHost, useWinWords } from '../../lib/winStore';
import { varBar } from './varBar';
import { leadRows } from './camLead';
import { gainBars, wiTop, wiX } from './whatIfPics';
import { CAUSE_COLORS } from '../../lib/palette';

export type Ok = Extract<CompareResult, { available: true }>;
export const CLS_COLOR: Record<string, string> = { 문제: '#C2410C', 보통: '#9AA3AF', 우수: '#2E7D32', '표본 적음': '#B8C0CC', '자료 부족': '#D5DAE1' };
export const JUDGED = new Set(['문제', '보통', '우수']);

export function CompareView({ cut }: { cut: 'B' | 'C' }) {
  const [r, err, , retry] = useAsync(() => api.compare(cut), [cut]);
  const [mode, setMode] = useSessionState<'rank' | 'funnel'>('timeline', 'cmp.mode', 'rank');
  const [eq, setEq] = useSessionState<string | null>('timeline', 'cmp.eq', null);
  if (!r) return <LoadState err={err} onRetry={retry} label="설비 비교를 계산하는 중…" />;
  if (!r.available) return <div className="panel empty" data-testid="cmp-none">{r.note}</div>;
  return (
    <div className="cmp-page" data-testid="compare">
      <div className="panel small" data-testid="cmp-summary">{r.summary}
        <span className="muted"> · bar {r.n_bars}개 · 설비 {r.n_equipments}대 · NG {r.n_ng}개 별도</span></div>
      <div className="cmp-layout">
        <div className="cmp-main">
        <section className="panel">
          <span className="panel-title">제품 모델 × 설비 (보정 MARGIN)</span>
          <CompareGrid r={r} sel={eq} onPick={setEq} />
        </section>
        <section className="panel">
          <div className="row">
            <span className="panel-title">설비 효과 (제품 모델 구성 보정 MARGIN, %p)</span>
            <span className="seg" role="group" aria-label="보기" style={{ marginLeft: 'auto' }}>
              <button type="button" className={mode === 'rank' ? 'on' : ''} data-testid="cmp-rank" onClick={() => setMode('rank')}>순위</button>
              <button type="button" className={mode === 'funnel' ? 'on' : ''} data-testid="cmp-funnel" onClick={() => setMode('funnel')}>깔때기</button>
            </span>
          </div>
          {r.effects.length > 0 && !r.effects.some((e) => JUDGED.has(e.cls)) && (
            <div className="small warn-txt" data-testid="cmp-few">판정한 설비 없음 — 판정은 설비마다 bar {r.levels?.judge_min_bars ?? 50}개·롤 {r.levels?.judge_min_rolls ?? 5}개 이상(대개 1~2주치 데이터)에서 합니다.
              {r.effects.some((e) => e.cls === '표본 적음') ? ' 흐린 점은 표본 적음 — 값과 CI 만 보이고 판정하지 않습니다.' : ''} 깔때기·격자·진단을 참고하세요</div>)}
          {r.levels && <div className="small muted" data-testid="cmp-levels">{['문제', '보통', '우수', '표본 적음', '자료 부족'].map((k) => `${k} ${r.levels!.counts[k] ?? 0}`).join(' · ')}
            {` (판정 bar ${r.levels.judge_min_bars}·롤 ${r.levels.judge_min_rolls} 이상, 표본 적음 bar ${r.levels.show_min_bars}·롤 ${r.levels.show_min_rolls} 이상)`}</div>}
          {mode === 'rank' ? <Ranking r={r} sel={eq} onPick={setEq} /> : <Funnel r={r} sel={eq} onPick={setEq} cut={cut} />}
          <div className="row small muted" style={{ gap: 8 }}>
            {Object.entries(CLS_COLOR).map(([k, c]) => <span key={k}><span style={{ display: 'inline-block', width: 10, height: 10, background: c, borderRadius: 2 }} /> {k}</span>)}
          </div>
        </section>
        </div>
        <div className="cmp-side">
          {eq ? <Diagnosis eq={eq} cut={cut} onClose={() => setEq(null)} />
            : <section className="panel empty small" data-testid="cmp-diag-empty">격자의 칸·설비 이름이나 순위의 설비를 누르면 그 설비의 진단</section>}
        </div>
      </div>
    </div>
  );
}

export function Ranking({ r, sel, onPick }: { r: Ok; sel: string | null; onPick: (e: string) => void }) {
  const rows = r.effects;
  const lim = Math.max(0.5, ...rows.flatMap((x) => [Math.abs(x.ci_lo ?? 0), Math.abs(x.ci_hi ?? 0)]));
  const W = 360, X = (v: number) => 90 + ((v + lim) / (2 * lim)) * (W - 100);
  return (
    <div className="cmp-rank" data-testid="cmp-ranking" style={{ maxHeight: 520, overflowY: 'auto' }}>
      <svg width={W} height={rows.length * 16 + 10} role="img" aria-label="설비 효과 순위">
        <line x1={X(0)} x2={X(0)} y1={0} y2={rows.length * 16 + 10} stroke="var(--border)" />
        {rows.map((x, i) => (
          <g key={x.equip} transform={`translate(0,${i * 16 + 8})`} style={{ cursor: 'pointer' }} onClick={() => onPick(x.equip)} data-testid="cmp-row" data-equip={x.equip} data-cls={x.cls}>
            <text x={84} y={4} fontSize={10} textAnchor="end" fontWeight={x.equip === sel ? 700 : 400}>{x.equip}</text>
            {x.trend === '악화' && <text x={W - 4} y={4} fontSize={11} textAnchor="end" fill="#C2410C" data-testid="cmp-trend" data-call="악화">↘</text>}
            {x.trend === '개선' && <text x={W - 4} y={4} fontSize={11} textAnchor="end" fill="#2E7D32" data-testid="cmp-trend" data-call="개선">↗</text>}
            <g opacity={x.cls === '표본 적음' ? 0.45 : 1}>
              {x.ci_lo != null && x.ci_hi != null && <line x1={X(x.ci_lo)} x2={X(x.ci_hi)} y1={0} y2={0} stroke={CLS_COLOR[x.cls]} strokeWidth={2} strokeDasharray={x.cls === '표본 적음' ? '3 2' : undefined} />}
              {x.effect != null && <circle cx={X(x.effect)} cy={0} r={4} fill={x.cls === '표본 적음' ? 'none' : CLS_COLOR[x.cls]} stroke={CLS_COLOR[x.cls]} />}
            </g>
            {x.cls === '자료 부족' && <text x={X(0) + 4} y={4} fontSize={9} fill="var(--muted)" data-testid="cmp-none-row">자료 부족</text>}
            <title>{x.cls === '자료 부족' ? `${x.equip} · 자료 부족 · bar ${x.n_bars} · 롤 ${x.n_rolls}`
              : x.cls === '표본 적음' ? `${x.equip} · 표본 적음 — 판정하지 않음 · 보정 전 ${fmt(x.raw ?? NaN, 2)} %p ± ${fmt(((x.ci_hi ?? 0) - (x.ci_lo ?? 0)) / 2, 2)} · bar ${x.n_bars} · 롤 ${x.n_rolls}`
              : `${x.equip} · ${x.cls} · 효과 ${fmt(x.effect ?? NaN, 2)} %p (보정 전 ${fmt(x.raw ?? NaN, 2)}) · bar ${x.n_bars} · 롤 ${x.n_rolls}${x.q != null ? ` · q ${fmt(x.q, 3)}` : ''}`}</title>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function Funnel({ r, sel, onPick, cut }: { r: Ok; sel: string | null; onPick: (e: string) => void; cut: string }) {
  const W = 380, H = 260, P = 34;
  const nmax = Math.max(...r.funnel.n, 1);
  const ymax = Math.max(2, ...r.funnel.points.map((p) => p.ratio ?? 0)) * 1.05;
  const xs = (n: number) => P + (n / nmax) * (W - P - 8), ys = (v: number) => H - P + 4 - (v / ymax) * (H - P - 8);
  const path = (a: number[]) => a.map((v, i) => `${i ? 'L' : 'M'}${xs(r.funnel.n[i])},${ys(Math.min(v, ymax))}`).join(' ');
  const cls = Object.fromEntries(r.effects.map((e) => [e.equip, e.cls]));
  return (
    <svg width={W} height={H} data-testid="cmp-funnel-svg" role="img" aria-label="깔때기 그림">
      <text x={4} y={12} fontSize={10} fill="#5B6470">{cut} 이하 비율 ÷ 제품 모델 구성 기대 (전체 {fmt(r.funnel.rate * 100, 1)} %)</text>
      <line x1={xs(0)} x2={xs(nmax)} y1={ys(1)} y2={ys(1)} stroke="#5B6470" />
      {(['95', '99.8'] as const).map((k) => (
        <g key={k} stroke={k === '95' ? '#B8BEC7' : '#7A8390'} fill="none" strokeDasharray={k === '95' ? '3 2' : undefined}>
          <path d={path(r.funnel.limits[k].hi)} /><path d={path(r.funnel.limits[k].lo)} />
        </g>))}
      {r.funnel.points.map((p) => p.ratio == null ? null : (
        <circle key={p.equip} cx={xs(p.n)} cy={ys(Math.min(p.ratio, ymax))} r={p.equip === sel ? 5 : 3.5} fill={CLS_COLOR[cls[p.equip] ?? '보통']}
          style={{ cursor: 'pointer' }} data-testid="cmp-funnel-pt" onClick={() => onPick(p.equip)}><title>{`${p.equip}: ${fmt(p.ratio, 2)}배 · bar ${p.n}`}</title></circle>))}
      <text x={W - 8} y={H - 6} fontSize={10} textAnchor="end" fill="#5B6470">bar 수 →</text>
    </svg>
  );
}

export function Diagnosis({ eq, cut, onClose }: { eq: string; cut: 'B' | 'C'; onClose: () => void }) { // (7단계 차례 3 걸음 4: also the 설비 요약 window's body)
  const [d, err, , retry] = useAsync(() => api.compareEquip(eq, cut), [eq, cut]);
  const nav = useAppNav();
  const inWindow = !!useWinHost(); // (7단계 차례 3 걸음 4: in the 설비 요약 window its head · ✕ · ③ are the window's)
  useEffect(() => { if (!inWindow) visit('equip', `② ${eq} 진단`, `/equipment?view=compare`); }, [eq]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="panel cmp-diag" data-testid="cmp-diag" data-equip={eq}>
      {!inWindow && <div className="row">
        <span className="panel-title">설비 진단 — {eq}</span>
        <button type="button" className="btn sm primary" style={{ marginLeft: 'auto' }} data-testid="cmp-to-roll" onClick={() => nav(`/roll/${encodeURIComponent(eq)}?tab=margin`)}>③ 에서 이 설비 보기 (마진·Grade)</button>
        <button type="button" className="btn sm" aria-label="진단 닫기" onClick={onClose}>✕</button>
      </div>}
      {!d ? <LoadState err={err} onRetry={retry} compact /> : !d.available ? <div className="small muted">{d.note}</div> : (
        <>
          {d.fragments ? <FragmentLine frags={d.fragments} testid="cmp-diag-conclusion" onLink={(l) => {
            const el = l.panel === 'rank' ? document.querySelector(`[data-testid="cmp-row"][data-equip="${eq}"]`)
              : document.querySelector(`[data-testid="cmp-diag"] [data-part="${l.panel}"]`);
            el?.scrollIntoView({ block: 'nearest' });
          }} /> : <div className="small chain-conclusion" data-testid="cmp-diag-conclusion">{d.conclusion}</div>}
          <div className="small panel-title" data-part="profile">요인 프로파일 (설비 평균 − 전체, %p, 제품 모델 구성 보정)</div>
          {d.profile.map((p) => {
            const m = Math.max(0.5, ...d.profile.map((x) => Math.abs(x.ci_hi)), ...d.profile.map((x) => Math.abs(x.ci_lo)));
            return (
              <div key={p.factor} className="row small chain-bar" data-testid="cmp-factor" data-factor={p.factor}>
                <span style={{ width: 92 }}>{p.name}</span>
                <span className="chain-track" style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: `${50 + Math.min(0, p.diff_pp) / m * 50}%`, width: `${Math.abs(p.diff_pp) / m * 50}%`,
                    background: p.ci_lo > 0 ? '#C2410C' : p.ci_hi < 0 ? '#2E7D32' : '#9AA3AF' }} />
                </span>
                <span style={{ width: 64, textAlign: 'right' }}>{p.diff_pp >= 0 ? '+' : ''}{fmt(p.diff_pp, 2)}</span>
              </div>
            );
          })}
          {d.variance && Object.keys(d.variance).length > 0 && <VarBar v={d.variance} tests={d.tests} />}{/* (rc10 #35 · U-187: the words as one 100 % bar — the table stays below) */}
          {d.cameras.length > 0 && <DecCams cams={d.cameras} />}{/* (rc10 N8 · U-187: the words as a bar per camera) */}
          <CamLeadLine eq={eq} />
          {d.trend && d.trend.days.length > 1 && <div data-part="trend"><TrendSpark t={d.trend} /></div>}
          {d.tests && d.tests.length > 0 && (
            <table className="tbl small" data-testid="cmp-tests">
              <thead><tr><th>변동</th><th>몫</th><th>p</th></tr></thead>
              <tbody>{d.tests.map((t) => (
                <tr key={t.part}><td>{t.part === '모델' ? '제품 모델' : t.part}</td>{/* (H6: the engine's name — barshape stays byte-for-byte) */}<td>{fmt(t.share * 100, 0)} %</td>
                  <td className={t.p != null && t.p < 0.05 ? 'warn-txt' : undefined}>{t.p == null ? '–' : t.p < 0.001 ? '< 0.001' : fmt(t.p, 3)}</td></tr>))}</tbody>
            </table>)}
          <EquipWhatIf eq={eq} cut={cut} />
          <EarlyLine e={d.early} />
          {d.position && <div data-part="position"><PositionCurve pos={d.position} /></div>}
          {d.direction && <div data-part="direction"><Rose r={d.direction} /></div>}
        </>
      )}
    </section>
  );
}

const DEC_W = 120;
/** rc10 N8 (U-187): '결정 카메라: FP3 12 · FP4 5' — a bar per camera (the answer's order · one scale = the largest n · the n beside). */
function DecCams({ cams }: { cams: { cam: string; n: number }[] }) {
  const wd = useWinWords(), top = Math.max(0, ...cams.map((c) => c.n));
  return (
    <div className="small" data-part="cameras" data-testid="cmp-deccam" data-w={DEC_W} data-top={top} style={{ margin: '4px 0' }}>
      <div className="panel-title">{wd('baro.cmp.decHead', {}, '결정 카메라 — 그 카메라에서 마진이 정해진 bar 수')}</div>
      {cams.map((c) => <div key={c.cam} data-testid="cmp-deccam-row" data-cam={c.cam} data-n={c.n} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={{ width: 40, flex: 'none' }}>{c.cam}</span>
        <svg width={DEC_W} height={12} style={{ flex: 'none' }} role="img" aria-label={`${c.cam} ${c.n}`}><rect x={0} y={1} width={DEC_W} height={10} fill="currentColor" fillOpacity={0.06} />
          <rect data-testid="cmp-deccam-bar" x={0} y={1} width={top > 0 ? (Math.max(0, c.n) / top) * DEC_W : 0} height={10} fill="var(--accent, #3b82f6)" /></svg>
        <span>{c.n}</span></div>)}
    </div>);
}

const VAR_W = 240;
const VAR_COL: Record<string, string> = { model: '#7cb4fb', roll: '#3b82f6', bar: '#1d4ed8' }; // (설비 순위 머리 #7's colours — one hue, outer → inner)
const VAR_WORD: Record<string, [string, string]> = { model: ['baro.k.product', '제품 모델'], roll: ['baro.k.roll', '롤'], bar: ['baro.k.bar', 'bar'] };
const pTxt = (p: number) => (p < 0.001 ? '< 0.001' : fmt(p, 3));

/** rc10 #35 · 차례 34 (U-187): 'within the equipment's variance' — one 100 % bar (cells = the answer's variance shares) with a
 *  ▼ over a cell for each test with p < 0.05 (the tests' own p · 롤 위치 inside the bar cell); the key carries the words' %. */
function VarBar({ v, tests }: { v: Record<string, number | null>; tests?: { part: string; share: number; p: number | null }[] }) {
  const wd = useWinWords();
  const { cells, marks, sum } = varBar(v, tests, VAR_W);
  if (!cells.length) return null;
  const word = (k: string) => (VAR_WORD[k] ? wd(VAR_WORD[k][0], {}, VAR_WORD[k][1]) : k);
  return (
    <div className="small" data-testid="cmp-var" data-sum={sum} data-sig={marks.length} style={{ margin: '4px 0' }}>
      <div className="panel-title">{wd('baro.cmp.varHead', {}, '설비 안 변동의 몫')}</div>
      <svg width={VAR_W} height={26} data-testid="cmp-var-svg" data-w={VAR_W} style={{ display: 'block' }} role="img"
        aria-label={cells.map((c) => `${word(c.key)} ${fmt(c.v * 100, 0)} %`).join(' · ')}>
        {cells.map((c) => (c.w > 0 ? <rect key={c.key} data-testid="cmp-var-seg" data-key={c.key} data-v={c.v} x={c.x} y={12} width={c.w} height={12}
          fill={VAR_COL[c.key] ?? '#9AA3AF'} stroke="var(--surface-1, #fff)" strokeWidth={1}><title>{`${word(c.key)} ${fmt(c.v * 100, 0)} %`}</title></rect> : null))}
        {marks.map((m) => <path key={m.part} data-testid="cmp-var-mark" data-part={m.part} data-key={m.key} data-p={m.p} d={`M${m.x - 5},1 L${m.x + 5},1 L${m.x},10 Z`} fill="#C2410C">
          <title>{`${m.part} p ${pTxt(m.p)}`}</title></path>)}
      </svg>
      <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: 10 }}>
        {cells.map((c) => { const ms = marks.filter((m) => m.key === c.key);
          return <span key={c.key} data-testid="cmp-var-key" data-key={c.key} style={{ whiteSpace: 'nowrap' }}>
            <i aria-hidden style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: VAR_COL[c.key] ?? '#9AA3AF', marginRight: 4 }} />
            {word(c.key)} {fmt(c.v * 100, 0)} %{ms.length > 0 && <span className="warn-txt"> ▼{ms.map((m) => (m.part === '롤 위치' ? ` ${m.part}` : '')).join('')}</span>}</span>; })}
      </div>
      <div className="muted" data-testid="cmp-var-read">{wd('baro.cmp.varRead', {}, '읽는 법: 칸 = 설비 안 변동의 몫(합 100 %) · ▼ = p < 0.05(롤 위치는 bar 칸 안) — 몫 · p 는 아래 표')}</div>
    </div>);
}

function TrendSpark({ t }: { t: EquipTrend }) {  // G3: daily mean MARGIN (dots), its EWMA (line), the call
  const W = 260, H = 60, P = 6;
  const v = [...t.mean, ...t.ewma].filter(Number.isFinite);
  const lo = Math.min(...v), hi = Math.max(...v);
  const xs = (i: number) => P + (i / Math.max(1, t.days.length - 1)) * (W - 2 * P), ys = (y: number) => H - P - ((y - lo) / (hi - lo || 1)) * (H - 2 * P);
  const col = t.call === '악화' ? '#C2410C' : t.call === '개선' ? '#2E7D32' : '#5B6470';
  return (
    <div className="small" data-testid="cmp-trend-spark" data-call={t.call}>
      일 단위 MARGIN 추세: <b style={{ color: col }}>{t.call}</b>{t.p != null ? ` (Mann–Kendall p ${fmt(t.p, 3)})` : ''} · {t.days[0]} ~ {t.days[t.days.length - 1]}
      <svg width={W} height={H} role="img" aria-label="일 단위 추세">
        {t.mean.map((y, i) => <circle key={i} cx={xs(i)} cy={ys(y)} r={2} fill="#B8BEC7" />)}
        <polyline points={t.ewma.map((y, i) => `${xs(i)},${ys(y)}`).join(' ')} fill="none" stroke={col} strokeWidth={1.8} />
      </svg>
    </div>
  );
}

function PositionCurve({ pos }: { pos: NonNullable<Extract<CompareEquip, { available: true }>['position']> }) {  // G6
  const W = 260, H = 70, P = 8;
  const pts = pos.curve.filter((c) => c.mean != null);
  if (!pts.length) return null;
  const v = pts.flatMap((c) => [c.mean! - (c.ci ?? 0), c.mean! + (c.ci ?? 0)]);
  const lo = Math.min(0, ...v), hi = Math.max(0, ...v);
  const xs = (f: number) => P + f * (W - 2 * P), ys = (y: number) => H - P - ((y - lo) / (hi - lo || 1)) * (H - 2 * P);
  return (
    <div className="small" data-testid="cmp-position">
      롤 위치 (시작 → 끝, 제품 모델 보정 %p){pos.pause ? ` · 정지 직후 bar ${pos.pause.diff >= 0 ? '+' : ''}${fmt(pos.pause.diff, 2)} %p (p ${fmt(pos.pause.p, 3)}, ${pos.pause.n_after}개)` : ''}
      <svg width={W} height={H} role="img" aria-label="롤 위치 곡선">
        <line x1={P} x2={W - P} y1={ys(0)} y2={ys(0)} stroke="var(--border)" />
        {pts.map((c, i) => { const x = xs((c.from + c.to) / 2); return (
          <g key={i}>{c.ci != null && <line x1={x} x2={x} y1={ys(c.mean! - c.ci)} y2={ys(c.mean! + c.ci)} stroke="#9AA3AF" />}<circle cx={x} cy={ys(c.mean!)} r={3} fill="#1F5FBF" /></g>); })}
        <polyline points={pts.map((c) => `${xs((c.from + c.to) / 2)},${ys(c.mean!)}`).join(' ')} fill="none" stroke="#1F5FBF" />
      </svg>
    </div>
  );
}

function Rose({ r }: { r: NonNullable<Extract<CompareEquip, { available: true }>['direction']> }) {  // G8: tilt direction (0° = +MD)
  const S = 120, c = S / 2, R = S / 2 - 12;
  const m = Math.max(1, ...r.counts);
  const wedge = (i: number) => {
    const a0 = (i * r.bin_deg * Math.PI) / 180, a1 = ((i + 1) * r.bin_deg * Math.PI) / 180, rr = (r.counts[i] / m) * R;
    return `M${c},${c} L${c + rr * Math.cos(a0)},${c - rr * Math.sin(a0)} A${rr},${rr} 0 0 0 ${c + rr * Math.cos(a1)},${c - rr * Math.sin(a1)} Z`;
  };
  const sig = r.p < 0.05 && r.R >= 0.5;
  return (
    <div className="small" data-testid="cmp-rose" data-sig={sig ? 1 : 0}>
      경사 방향: 평균 {fmt(r.mean_deg, 0)}° · R {fmt(r.R, 2)} · Rayleigh p {r.p < 0.001 ? '< 0.001' : fmt(r.p, 3)}{sig ? ' — 체계적 치우침' : ''}
      <svg width={S} height={S} role="img" aria-label="경사 방향 장미">
        <circle cx={c} cy={c} r={R} fill="none" stroke="var(--border)" />
        <text x={S - 2} y={c - 2} fontSize={8} textAnchor="end" fill="#5B6470">+MD</text>
        <text x={c + 2} y={10} fontSize={8} fill="#5B6470">+CD</text>
        {r.counts.map((_, i) => <path key={i} d={wedge(i)} fill={sig ? '#C2410C' : '#9AA3AF'} opacity={0.7} />)}
      </svg>
    </div>
  );
}

/** rc4 카메라별 구간의 설비 활용: over the equipment's latest bars, how often each camera's own segment starts first
 *  (ahead of the others by ≥ n layers) and its share of the events; 표본 적음 below the judging level.
 *  rc10 N1 (U-187): the table's two shares as two bars per camera on one 0 ~ 100 % scale (lead_share dark · event_share light ·
 *  the top camera bold · 표본 적음 hatched) — the numbers in the balloon · the table behind '자세히'. */
const LEAD_W = 200, LEAD_X = 44, LEAD_ROW = 20;
function CamLeadLine({ eq }: { eq: string }) {
  const [r, err, , retry] = useAsync(() => api.camLead(eq), [eq]);
  const wd = useWinWords();
  if (!r) return <LoadState err={err} onRetry={retry} compact />;
  if (!r.n_moved) return <div className="small muted" data-part="cam-lead" data-testid="cmp-camlead">먼저 움직이는 카메라: 움직인 bar 없음 (최근 bar {r.n_bars})</div>;
  const rows = leadRows(r.cams, r.top, LEAD_W), hatch = `cmp-lead-hatch-${eq.replace(/[^A-Za-z0-9_-]/g, '_')}`;
  const wLead = wd('baro.cmp.leadLead', {}, '먼저 움직임'), wEv = wd('baro.cmp.leadEvent', {}, '사건 몫');
  const tip = (c: (typeof rows)[number]) => `${c.cam} — ${wLead} ${c.lead} (${fmt((c.lead_share ?? 0) * 100, 0)} %) · ${wEv} ${c.events} (${fmt((c.event_share ?? 0) * 100, 0)} %)`;
  return (
    <div className="small" data-part="cam-lead" data-testid="cmp-camlead" data-few={r.few ? 1 : 0} data-top={r.top ?? ''}
      title={`카메라마다 자기 변위의 추세 구간·사건 중 첫 움직임이 다른 카메라보다 ${r.lead_layers}층 이상 먼저인 bar 의 몫 · 사건 몫 = 그 카메라의 사건 ÷ 모든 사건`}>
      <b>먼저 움직이는 카메라</b>{r.top ? ` ${r.top}` : ' 없음'}{r.few && <span className="chip warn" data-testid="cmp-camlead-few" style={{ marginLeft: 4 }}>표본 적음 (움직인 bar {r.n_moved} &lt; {r.min_bars})</span>}
      <svg width={LEAD_X + LEAD_W + 4} height={rows.length * LEAD_ROW + 16} data-testid="cmp-camlead-svg" data-w={LEAD_W} data-x0={LEAD_X} style={{ display: 'block', margin: '2px 0' }} role="img"
        aria-label={rows.map(tip).join(' · ')}>
        <defs><pattern id={hatch} width={4} height={4} patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width={4} height={4} fill="var(--accent, #3b82f6)" fillOpacity={0.35} /><line x1={0} y1={0} x2={0} y2={4} stroke="var(--surface-1, #fff)" strokeWidth={2} /></pattern></defs>
        {rows.map((c, i) => { const y = i * LEAD_ROW;
          return <g key={c.cam} data-testid="cmp-camlead-row" data-cam={c.cam} data-lead={c.lead_share ?? ''} data-event={c.event_share ?? ''} data-top={c.top ? 1 : 0}><title>{tip(c)}</title>
            <text x={0} y={y + 13} fontSize={12} fontWeight={c.top ? 700 : 400} fill="var(--text-1)">{c.cam}</text>
            <rect x={LEAD_X} y={y + 2} width={LEAD_W} height={15} fill="currentColor" fillOpacity={0.06} />
            <rect data-testid="cmp-camlead-lead" x={LEAD_X} y={y + 2} width={c.lw} height={7} fill={r.few ? `url(#${hatch})` : 'var(--accent, #3b82f6)'} stroke={c.top ? 'var(--text-1)' : 'none'} strokeWidth={c.top ? 1 : 0} />
            <rect data-testid="cmp-camlead-event" x={LEAD_X} y={y + 10} width={c.ew} height={7} fill="var(--accent, #3b82f6)" fillOpacity={0.35} /></g>; })}
        <g transform={`translate(0,${rows.length * LEAD_ROW})`}>{[0, 0.5, 1].map((f) => <text key={f} x={LEAD_X + f * LEAD_W} y={12} fontSize={12} textAnchor={f === 0 ? 'start' : f === 1 ? 'end' : 'middle'} fill="var(--text-2, #8a93a0)">{fmt(f * 100, 0)} %</text>)}</g>
      </svg>
      <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: 10 }} data-testid="cmp-camlead-key">
        <span><i aria-hidden style={{ display: 'inline-block', width: 9, height: 9, background: 'var(--accent, #3b82f6)', marginRight: 4 }} />{wLead}</span>
        <span><i aria-hidden style={{ display: 'inline-block', width: 9, height: 9, background: 'var(--accent, #3b82f6)', opacity: 0.35, marginRight: 4 }} />{wEv}</span></div>
      <span className="muted">움직인 bar {r.n_moved} / 최근 bar {r.n_bars} · 한 카메라가 먼저 {r.n_led} · 사건 {r.n_events}</span>
      <div className="muted" data-testid="cmp-camlead-read">{wd('baro.cmp.leadRead', {}, '읽는 법: 진한 막대 = 먼저 움직인 bar 의 몫 · 옅은 막대 = 사건 몫(한 눈금 100 %) · 굵은 이름 = 맨 위 카메라 · 빗금 = 표본 적음 — 수는 풍선 · 표는 자세히')}</div>
      <details data-testid="cmp-camlead-more"><summary>{wd('baro.cmp.more', {}, '자세히')}</summary>
        <table className="tbl small" data-testid="cmp-camlead-table">
          <thead><tr><th>카메라</th><th>먼저 움직임</th><th>사건 몫</th></tr></thead>
          <tbody>{r.cams.map((c) => (
            <tr key={c.cam} data-cam={c.cam}><td>{c.cam}</td><td>{c.lead} ({fmt((c.lead_share ?? 0) * 100, 0)} %)</td><td>{c.events} ({fmt((c.event_share ?? 0) * 100, 0)} %)</td></tr>))}</tbody>
        </table></details>
    </div>
  );
}

/** K7 설비 만약 분석: the equipment's latest bars without each factor group and each top factor (on [계산]).
 *  rc10 N2 (U-187): the words as pictures — per group a dumbbell (now ● → that group removed, the group's colour · one axis
 *  0 ~ 10 · 20 · 50 · 100 %) and the top factors' gain_pp as bars on one scale (the largest) · the words behind '자세히'. */
const WI_W = 200, WI_LBL = 150, WI_FW = 120;
function EquipWhatIf({ eq, cut }: { eq: string; cut: 'B' | 'C' }) {
  const [asked, setAsked] = useState<string | null>(null);
  const key = `${eq}|${cut}`, on = asked === key;
  const [r, err, , retry] = useAsync(() => (on ? api.equipWhatIf(eq, cut) : Promise.resolve(null)), [eq, cut, on]);
  const wd = useWinWords();
  const lbl = (k: string, name: string) => wd(`baro.lbl.${k}`, {}, name);
  const pc = (v: number) => `${fmt(v * 100, 0)} %`;
  const groups = r?.groups ?? [], top = wiTop([r?.now, ...groups.map((g) => g.share)]), bars = gainBars(r?.factors, WI_FW);
  const row = { display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 } as const;
  const name = { width: WI_LBL, flex: 'none', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } as const;
  return (
    <div className="small" data-part="whatif" data-testid="cmp-whatif">
      <b>설비 만약 분석</b> — 없애면 {cut} 이하 비율{' '}
      {!on ? <button type="button" className="btn sm" data-testid="cmp-whatif-run" onClick={() => setAsked(key)}>계산</button>
        : !r ? <LoadState err={err} onRetry={retry} compact /> : !r.n ? <span className="muted">마진 값이 있는 bar 없음 (DB 데이터셋만)</span> : (
          <div data-testid="cmp-whatif-result" data-now={r.now ?? ''} data-top={top}>
            <div>지금 {pc(r.now ?? 0)} (최근 bar {r.n}{r.n >= r.cap ? `, 최대 ${r.cap}` : ''})</div>
            {groups.length > 0 && <div data-testid="cmp-whatif-bells" data-w={WI_W}>
              {groups.map((g) => { const x0 = wiX(r.now ?? 0, top, 4, WI_W), x1 = wiX(g.share, top, 4, WI_W), col = CAUSE_COLORS[g.key] ?? 'currentColor';
                return <div key={g.key} style={row} data-testid="cmp-whatif-bell" data-key={g.key} data-v={g.share} data-gain={g.gain_pp}>
                  <span style={name} title={lbl(g.key, g.name)}>{lbl(g.key, g.name)}</span>
                  <svg width={WI_W + 8} height={14} style={{ flex: 'none' }} role="img" aria-label={`${lbl(g.key, g.name)} ${pc(r.now ?? 0)} → ${pc(g.share)}`}>
                    <title>{`${pc(r.now ?? 0)} → ${pc(g.share)} (${g.gain_pp >= 0 ? '−' : '+'}${fmt(Math.abs(g.gain_pp), 0)} %p)`}</title>
                    <line x1={4} x2={4 + WI_W} y1={7} y2={7} stroke="currentColor" strokeOpacity={0.15} />
                    <line x1={x0} x2={x1} y1={7} y2={7} stroke={col} strokeWidth={2} strokeOpacity={0.6} />
                    <circle data-testid="cmp-whatif-bell-now" cx={x0} cy={7} r={4.5} fill="currentColor" />
                    <circle data-testid="cmp-whatif-bell-g" cx={x1} cy={7} r={3} fill={col} /></svg>
                  <span style={{ whiteSpace: 'nowrap' }}>{pc(g.share)}</span></div>; })}
              <div style={row}><span style={name} /><span style={{ width: WI_W + 8, display: 'flex', justifyContent: 'space-between', padding: '0 4px', boxSizing: 'border-box' }} className="muted" data-testid="cmp-whatif-axis">
                <span>0 %</span><span>{pc(top / 2)}</span><span>{pc(top)}</span></span></div>
            </div>}
            {bars.length > 0 && <div data-testid="cmp-whatif-gains" data-w={WI_FW}>
              <div className="muted">{wd('baro.cmp.wiGainHead', {}, '요인 상위 5 — 없애면 줄어드는 %p')}</div>
              {bars.map((f) => <div key={f.key} style={row} data-testid="cmp-whatif-gain" data-key={f.key} data-v={f.gain_pp}>
                <span style={name} title={lbl(f.key, f.name)}>{lbl(f.key, f.name)}</span>
                <svg width={WI_FW + 8} height={12} style={{ flex: 'none' }}><rect data-testid="cmp-whatif-gain-bar" x={4} y={2} width={f.len} height={8} fill={f.gain_pp >= 10 ? '#C2410C' : 'currentColor'} fillOpacity={f.gain_pp >= 10 ? 0.9 : 0.55} /></svg>
                <span className={f.gain_pp >= 10 ? 'warn-txt' : undefined} style={{ whiteSpace: 'nowrap' }}>−{fmt(Math.max(0, f.gain_pp), 0)} %p</span></div>)}
            </div>}
            <div className="muted" data-testid="cmp-whatif-read">{wd('baro.cmp.wiRead', {}, '읽는 법: ● 지금 → 색 점 = 그 갈래를 없앤 뒤의 비율(한 축) · 막대 = 요인을 없애면 줄어드는 %p(한 눈금 = 가장 큰 것) — 글은 자세히')}</div>
            <details data-testid="cmp-whatif-more"><summary>{wd('baro.cmp.more', {}, '자세히')}</summary>
              지금 {pc(r.now ?? 0)} (최근 bar {r.n}{r.n >= r.cap ? `, 최대 ${r.cap}` : ''}) · {groups.map((g) => `${g.name.split(' (')[0]} ${pc(g.share)}`).join(' · ')}
              <div>요인 상위 5: <TopFactors f={r.factors} /></div></details>
          </div>)}
    </div>
  );
}

