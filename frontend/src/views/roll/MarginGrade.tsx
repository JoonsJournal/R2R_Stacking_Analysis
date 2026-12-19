// ③ 마진·Grade 탭 (PLAN C3 · H11): for the rolls chosen in ③ (none chosen: every roll shown) — why the grades dropped
// (cause group → factor, bar count and mean %p), a shape index against the final MARGIN with the conversion line and
// where it meets the grade limits ("이 지수가 n 이면 B"), and the index per final grade as box plots with the
// Kruskal–Wallis test and ε². The numbers: GET …/margin-grade (the bar table = the ④ panel = the quality chain).
import { Fragment, useState } from 'react';
import { useSessionState } from '../../lib/viewState';
import { api, type EarlyPower, type MarginGrade as MG, type WhatIfShare } from '../../api';
import { useAsync } from '../../hooks';
import { barHref, fmt } from '../../lib/format';
import { outNote, useCardZoom } from '../../lib/cardZoom';
import { ZoomNote } from '../../lib/zoomNote';
import { gradeColor } from '../../lib/grade';
import { useAppNav } from '../../lib/nav';
import { CAUSE_COLORS } from '../../lib/palette';
import { LoadState } from '../../components/LoadState';
import { L } from '../../lib/labels';
import { EarlyLine, TopFactors } from '../../components/AnalysisLines';
import { useWinHost, useWinWords, useWinWordsNode } from '../../lib/winStore';

const METRICS: [string, string][] = [['Tilt', 'Tilt'], ['Bow', 'Bow'], ['Zigzag', 'Zigzag'], ['Scale', 'Scale-profile'], ['Twist', 'Twist'],
  ['Envelope', 'Envelope'], ['Overlap', 'Overlap'], ['BSI', 'BSI'], ['Tilt_MD', 'Tilt MD'], ['Tilt_CD', 'Tilt CD']];
const GRADES = ['A', 'B', 'C', 'D', 'E'] as const;

/** 5단계 차례 4 걸음 4 (a 2판 window): its index (the window's option), the answers (the frame's store) and the what-if (the
 *  window's command — asked when pressed there) — no select, no button, no question of its own. The old frame: none. */
export type MarginGiven = {
  metric: string; mg: { data: MG | null; err: string | null; retry: () => void };
  whatif: { can: boolean; on: boolean; data: WhatIfRolls | null; err: string | null; retry: () => void };
  /** 차례 4 걸음 15: the equipment's 초기 20층 예측력 — the frame's answer (asked only when the bars have MARGIN) */
  early: EarlyPower | null;
};
type WhatIfRolls = { cut: string; rolls: ({ roll_id: string } & WhatIfShare)[] };
export function MarginGradeTab({ eq, product, rolls, picked, given }: { eq: string; product: string; rolls: string[]; picked: boolean; given?: MarginGiven }) {
  const [metric0, setMetric] = useSessionState('roll', 'margin.metric', 'Tilt'); // S2
  const metric = given ? given.metric : metric0;
  const [r0, err0, , retry0] = useAsync(() => (given ? Promise.resolve(null) : api.marginGrade(eq, product, metric, rolls)), [eq, product, metric, rolls.join(','), !!given]);
  const r = given ? given.mg.data : r0, err = given ? given.mg.err : err0, retry = given ? given.mg.retry : retry0;
  const w = useWinWords(); // (5단계 차례 4 걸음 13: the terms' words in a 2판 window — rc8's in the old frame)
  return (
    <div data-testid="margin-grade">
      <div className="row small" style={{ gap: 8, flexWrap: 'wrap' }}>
        <span className="muted" data-testid="mg-scope">{picked ? w('baro.mg.scopePicked', { n: rolls.length }, `③ 에서 선택한 롤 ${rolls.length}개`) : w('baro.mg.scopeAll', { n: rolls.length }, `화면의 설비·제품 모델 전체 (표시 중 롤 ${rolls.length}개)`)}{r ? w('baro.mg.scopeBars', { n: r.n_bars, k: r.n_worse }, ` · bar ${r.n_bars} · B 이하 ${r.n_worse}`) : ''}</span>
        {!given && <><label htmlFor="mg-metric" className="muted">지수</label>
        <select id="mg-metric" className="select sm" value={metric} onChange={(e) => setMetric(e.target.value)}>
          {METRICS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select></>}
        {r && <span className="muted">{r.elapsed_ms != null ? `${Math.round(r.elapsed_ms)} ms` : ''}</span>}
      </div>
      {!r ? <LoadState err={err} onRetry={retry} compact /> : (
        <div className="mg-grid">
          <Ranking r={r} />
          <Scatter r={r} />
          <Boxes r={r} />
        </div>
      )}
      <RollWhatIf eq={eq} product={product} rolls={rolls} picked={picked} given={given?.whatif} />
      {given ? (given.early ? <EarlyLine e={given.early} /> : null) : <EarlyOfEquip eq={eq} />}
    </div>
  );
}

/** K7 롤 만약 분석 (common 2.8): per picked roll, the C-or-worse share now and with each factor group taken out (the
 *  bars' what-if, DB bars) — at most WI_MAX rolls, computed only when [계산] is pressed (A-2: the tab draws first). */
const WI_MAX = 4;
function RollWhatIf({ eq, product, rolls, picked, given }: { eq: string; product: string; rolls: string[]; picked: boolean; given?: MarginGiven['whatif'] }) {
  const key = `${eq}|${product}|${rolls.join(',')}`;
  const [asked, setAsked] = useState<string | null>(null);
  const can = given ? given.can : picked && rolls.length <= WI_MAX;
  const on = given ? given.on : can && asked === key;
  const [r0, err0, , retry0] = useAsync(() => (!given && on ? api.rollWhatIf(eq, { product, rolls, cut: 'C' }) : Promise.resolve(null)), [eq, product, rolls.join(','), on, !!given]);
  const r = given ? given.data : r0, err = given ? given.err : err0, retry = given ? given.retry : retry0;
  const w = useWinWords(), wn = useWinWordsNode();
  return (
    <div className="panel" data-testid="mg-whatif">
      <span className="panel-title">{wn('baro.mg.wiTitle', {}, <>롤 {L('what_if')} — 갈래를 없애면 C 이하 비율</>)}</span>
      {!can ? <div className="small muted">{wn('baro.mg.wiCan', { n: WI_MAX }, <>③ 매트릭스에서 롤을 {WI_MAX}개까지 고르면 계산합니다 (bar 마다 {L('what_if')})</>)}</div>
        : !on ? <div className="row small" style={{ gap: 8 }}><span className="muted">{wn('baro.mg.wiReady', { n: rolls.length }, <>고른 롤 {rolls.length}개의 bar 마다 {L('what_if')} (몇 초 걸릴 수 있음)</>)}</span>
          {given ? <span className="muted" data-testid="mg-whatif-by-cmd">{w('baro.mg.wiByCmd', {}, '')}</span> : <button type="button" className="btn sm" data-testid="mg-whatif-run" onClick={() => setAsked(key)}>계산</button>}</div>
        : !r ? <LoadState err={err} onRetry={retry} compact /> : (
          <table className="tbl small">
            <thead><tr><th>{w('baro.mg.wiRoll', {}, '롤')}</th><th>bar</th><th>{w('baro.mg.wiNow', {}, '지금')}</th><th>{w('baro.mg.wiBell', {}, '지금 → 없애면 (0 ~ 100 %)')}</th>{(r.rolls.find((x) => x.groups)?.groups ?? []).map((g) => <th key={g.key}>{wn('baro.mg.wiWithout', { g: w(`baro.lbl.${g.key}`, {}, g.name) }, <>{g.name} 없애면</>)}</th>)}<th>{w('baro.mg.wiTop', {}, '요인 상위 5 (없애면 %p)')}</th></tr></thead>
            <tbody>
              {r.rolls.map((x) => (
                <tr key={x.roll_id} data-testid="mg-whatif-row">
                  <td>{x.roll_id}</td><td>{x.n}</td>
                  {!x.n ? <td colSpan={5} className="muted">{w('baro.mg.wiNoMargin', {}, '마진 값이 있는 bar 없음 (DB 데이터셋만)')}</td> : <>
                    <td>{fmt((x.now ?? 0) * 100, 0)} %</td>
                    <td data-testid="mg-whatif-bell">{/* (rc10 #33 · U-187: now → each group removed, as dots on 0 ~ 100 %) */}
                      <svg width={WB + 8} height={14}><line x1={4} x2={4 + WB} y1={7} y2={7} stroke="currentColor" strokeOpacity={0.15} />
                        {(x.groups ?? []).map((g) => <g key={g.key} data-testid="mg-whatif-bell-g" data-key={g.key} data-v={g.share}>
                          <line x1={4 + WB * (x.now ?? 0)} x2={4 + WB * g.share} y1={7} y2={7} stroke={CAUSE_COLORS[g.key] ?? 'currentColor'} strokeWidth={2} strokeOpacity={0.6} />
                          <circle cx={4 + WB * g.share} cy={7} r={3} fill={CAUSE_COLORS[g.key] ?? 'currentColor'} /></g>)}
                        <circle cx={4 + WB * (x.now ?? 0)} cy={7} r={3.5} fill="currentColor" data-testid="mg-whatif-bell-now" data-v={x.now ?? 0} /></svg></td>
                    {(x.groups ?? []).map((g) => <td key={g.key} className={g.gain_pp >= 10 ? 'warn-txt' : undefined}>{fmt(g.share * 100, 0)} % <span className="muted">({g.gain_pp >= 0 ? '−' : '+'}{fmt(Math.abs(g.gain_pp), 0)} %p)</span></td>)}
                    <td data-testid="mg-whatif-factors"><TopFactors f={x.factors} /></td>
                  </>}
                </tr>))}
            </tbody>
          </table>
        )}
    </div>
  );
}

const WB = 120; // (rc10 #33: the dumbbell's width)
/** rc10 #34 (U-187): the mean margin used as a bar on one scale (the largest of the ranking) — the number stays beside it. */
function RankBar({ v, top, col, faint = false }: { v: number | null; top: number; col?: string; faint?: boolean }) {
  return <svg width={104} height={10} data-testid="mg-rank-bar" data-v={v ?? ''}><rect x={0} y={1} width={v == null ? 0 : Math.max(0.5, (100 * Math.max(0, v)) / top)} height={8} fill={col ?? 'currentColor'} fillOpacity={faint ? 0.45 : 0.9} /></svg>;
}

function Ranking({ r }: { r: MG }) {
  const w = useWinWords(), wn = useWinWordsNode();
  const top = r.ranking.reduce((m, g) => g.factors.reduce((a, f) => Math.max(a, f.mean_pp ?? 0), Math.max(m, g.mean_pp ?? 0)), 0) || 1;
  return (
    <div className="panel" data-testid="mg-ranking">
      <span className="panel-title">{w('baro.mg.rankTitle', {}, '등급 하락 요인 순위')}</span>
      <div className="small muted">{wn('baro.mg.rankSub', {}, <>B 이하 bar 의 {L('main_factor')} (원인 층 기준) — bar 수 · 평균 마진 소모</>)}</div>
      {!r.ranking.length && <div className="small muted">{w('baro.mg.rankNone', {}, 'B 이하 bar 가 없거나 원인 분해가 없습니다')}</div>}
      <table className="mini">
        <tbody>
          {r.ranking.map((g) => (
            <Fragment key={g.key}>
              <tr key={g.key} data-testid="mg-rank-group" data-key={g.key}>
                <td><i className="sw" style={{ background: CAUSE_COLORS[g.key] }} /> <b>{w(`baro.lbl.${g.key}`, {}, g.name)}</b></td><td>{g.n} bar</td><td>{fmt(g.mean_pp, 1)} %p</td><td><RankBar v={g.mean_pp} top={top} col={CAUSE_COLORS[g.key]} /></td>
              </tr>
              {g.factors.map((f) => (
                <tr key={f.key} data-testid="mg-rank-factor"><td style={{ paddingLeft: 18 }}>{w(`baro.lbl.${f.key}`, {}, f.name)}</td><td>{f.n} bar</td><td>{fmt(f.mean_pp, 1)} %p</td><td><RankBar v={f.mean_pp} top={top} col={CAUSE_COLORS[g.key]} faint /></td></tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Scatter({ r }: { r: MG }) {
  const nav = useAppNav();
  const host = useWinHost(); // (차례 4 걸음 9: a 2판 window — a double click: the detail pane looks at the bar; the old frame: a click goes to it)
  const w = useWinWords(), wn = useWinWordsNode();
  const W = 340, H = 220, P = 34;
  const pts = r.points;
  const xs = pts.map((p) => p.value!), ys = pts.map((p) => 100 - p.final_margin!);
  const cuts = Object.values(r.line?.cuts ?? {}).map((c) => c?.value).filter((v): v is number => v != null);
  const lims = [r.line?.limits.A, r.line?.limits.B].filter((v): v is number => v != null).map((v) => 100 - v);
  const fx0 = pts.length ? Math.min(...xs, ...cuts.filter((c) => Math.abs(c) < 10 * Math.max(...xs.map(Math.abs)))) : 0, fx1 = pts.length ? Math.max(...xs, ...cuts.filter((c) => Math.abs(c) < 10 * Math.max(...xs.map(Math.abs)))) : 1;
  const z = useCardZoom({ full: [fx0, fx1 > fx0 ? fx1 : fx0 + 1], plotX: P, plotW: W - P - 8, valueW: P, name: 'mgscatter' }); // (U-185: the index across · Shift + wheel on the left axis — 0 stays at the bottom · Home)
  if (!pts.length) return <div className="panel small muted">{w('baro.mg.scNone', {}, '지수와 최종 MARGIN 이 함께 있는 bar 가 없습니다')}</div>;
  const x0 = z.a, x1 = z.b;
  const y0 = 0, y1 = (Math.max(...ys, ...lims) * 1.1 || 1) * z.vz;
  const X = (v: number) => P + ((v - x0) / (x1 - x0 || 1)) * (W - P - 8), Y = (v: number) => H - P + 4 - ((v - y0) / (y1 - y0)) * (H - P - 4);
  const outs = pts.filter((p) => p.value! < x0 || p.value! > x1 || 100 - p.final_margin! > y1), note = outNote(z.zoomed, outs.length, outs.filter((p) => p.final_grade != null && p.final_grade >= 'B').length); // (검토 S7-119: NG = our Grade B or worse)
  return (
    <div className="panel" data-testid="mg-scatter">
      <span className="panel-title">{wn('baro.mg.scTitle', { m: r.metric_label }, <>{r.metric_label} ↔ 마진 소모 (100 − 최종 MARGIN)</>)}</span>
      <div ref={z.ref} style={{ width: W }} data-testid="mg-scatter-box" data-range={z.rangeAttr}>
      <svg width={W} height={H} role="img" aria-label={w('baro.mg.scAria', {}, '지수와 마진 소모 산점도, 환산선')}>
        <defs><clipPath id="mg-clip"><rect x={P} y={0} width={W - P} height={H - P + 4} /></clipPath></defs>
        <line x1={P} x2={W} y1={H - P + 4} y2={H - P + 4} stroke="var(--line)" />
        <line x1={P} x2={P} y1={0} y2={H - P + 4} stroke="var(--line)" />
        {lims.map((v, i) => <g key={i}><line x1={P} x2={W} y1={Y(v)} y2={Y(v)} stroke={gradeColor(i === 0 ? 'B' : 'C')} strokeDasharray="4 3" />
          <text x={W - 2} y={Y(v) - 2} fontSize={12} textAnchor="end" fill="var(--muted)">→{i === 0 ? 'B' : 'C'}</text></g>)}
        <g clipPath="url(#mg-clip)">
        {pts.map((p) => (
          <circle key={p.uid} cx={X(p.value!)} cy={Y(100 - p.final_margin!)} r={3} fill={gradeColor((p.final_grade ?? null) as 'A' | null)} stroke="#1C1F24" strokeWidth={0.4}
            style={{ cursor: 'pointer' }} data-testid="mg-point" data-nav-skip data-uid={p.uid}
            {...(host?.lookAt ? { onDoubleClick: () => host.lookAt?.(p.uid) } : { onClick: () => nav(barHref(p.uid)) })}>
            <title>{w('baro.mg.scPoint', { bar: p.label, m: r.metric_label, v: fmt(p.value, 2), u: unitWord(r.unit, w), mg: fmt(p.final_margin, 1), g: p.final_grade ?? '–' }, `${p.label} · ${r.metric_label} ${fmt(p.value, 2)} ${r.unit} · 최종 MARGIN ${fmt(p.final_margin, 1)} % (${p.final_grade ?? '–'})`)}</title>
          </circle>
        ))}
        {r.line && <line x1={X(x0)} x2={X(x1)} y1={Y(r.line.intercept + r.line.slope * x0)} y2={Y(r.line.intercept + r.line.slope * x1)} stroke="#1C1F24" strokeWidth={1.4}
          data-testid="mg-line" />}
        {r.line && Object.entries(r.line.cuts).map(([g, c]) => (c?.value != null && Number.isFinite(c.value) ? <g key={g} data-testid="mg-cut-line" data-grade={g} data-v={c.value} data-weak={c.weak ? 1 : 0}
          opacity={c.weak ? 0.45 : 1}><title>{`${w('baro.mg.scCut', {}, '관리 한계')}: ${c.text}`}</title>{/* (rc10 N7 · U-187: the cut's index on the scatter — the words stay below) */}
          <line x1={X(c.value)} x2={X(c.value)} y1={0} y2={H - P + 4} stroke={gradeColor(g as 'B')} strokeWidth={1.4} strokeDasharray="5 3" />
          <text x={X(c.value) > W - 24 ? X(c.value) - 3 : X(c.value) + 3} y={H - P - 2} fontSize={12} textAnchor={X(c.value) > W - 24 ? 'end' : 'start'} fill={gradeColor(g as 'B')}>{g}</text></g> : null))}
        </g>
        <text x={P} y={H - 4} fontSize={12} fill="var(--muted)">{fmt(x0, 2)}</text>
        <text x={W - 4} y={H - 4} fontSize={12} textAnchor="end" fill="var(--muted)">{fmt(x1, 2)} {unitWord(r.unit, w)}</text>
        <text x={P - 4} y={10} fontSize={12} textAnchor="end" fill="var(--muted)">{fmt(y1, 0)}</text>
        {note && <ZoomNote x={W - 10} y={lims.map((v) => Y(v) - 2).filter((ly) => ly > -4 && ly < H).sort((p, q) => p - q).reduce((yy, ly) => (Math.abs(yy - ly) < 13 ? ly + 14 : yy), 12)} text={note} fill="var(--muted)" />} {/* (검토 S7-120 §2: under the →B · →C words when they are in its way) */}
      </svg></div>
      {r.line ? (
        <div className="small" data-testid="mg-cuts">
          {wn('baro.mg.scLine', { a: fmt(r.line.intercept, 2), b: fmt(r.line.slope, 3), r: fmt(r.line.r, 2), n: r.line.n }, <>환산선 (Theil–Sen, 벗어난 bar 에 강함): 마진 소모 = {fmt(r.line.intercept, 2)} + {fmt(r.line.slope, 3)} × 지수 (r {fmt(r.line.r, 2)}, bar {r.line.n})</>)}
          {r.line.leverage_note && <span className="warn-txt" data-testid="mg-leverage">{wn('baro.mg.scLeverage', { note: r.line.leverage_note }, <> · {r.line.leverage_note} — 한계는 가능성 수준</>)}</span>}
          {Object.entries(r.line.cuts).map(([g, c]) => c && <div key={g} data-testid="mg-cut" data-grade={g} data-already={c.already ? 1 : undefined}
            className={c.weak ? 'muted' : undefined}><b>{w('baro.mg.scCut', {}, '관리 한계')}</b>: {c.text}</div>)}
          {Object.values(r.line.cuts).some((c) => c?.value != null) && <div className="muted" data-testid="mg-cut-read">{w('baro.mg.scCutRead', {}, '읽는 법: 세로 점선 = 관리 한계의 지수 자리(등급 색) · 옅음 = 약한 환산선 — 지수와 무관하게 이미 넘은 등급은 글만')}</div>}
        </div>
      ) : <div className="small muted">{w('baro.mg.scNoLine', {}, '환산선 없음 (bar 3개 미만 또는 지수가 모두 같음)')}</div>}
    </div>
  );
}

/** 차례 4 걸음 13: the server's per-layers unit ("µm/100층") as the 2판's word — the old frame: as given. */
function unitWord(u: string, w: ReturnType<typeof useWinWords>): string {
  const m = /^µm\/(\d+)층$/.exec(u);
  return m ? w('baro.mg.unitPer', { n: m[1] }, u) : u;
}

function Boxes({ r }: { r: MG }) {
  const w = useWinWords(), wn = useWinWordsNode();
  const W = 320, H = 200, P = 30;
  const gs = GRADES.filter((g) => r.by_grade[g]?.n);
  const all = gs.flatMap((g) => [r.by_grade[g].min!, r.by_grade[g].max!]);
  if (!gs.length) return <div className="panel small muted">{w('baro.mg.bxNone', {}, '등급과 지수가 함께 있는 bar 가 없습니다')}</div>;
  const lo = Math.min(...all), hi = Math.max(...all);
  const Y = (v: number) => H - 20 - ((v - lo) / (hi - lo || 1)) * (H - 30);
  const bw = (W - P) / gs.length;
  return (
    <div className="panel" data-testid="mg-boxes">
      <span className="panel-title">{wn('baro.mg.bxTitle', { m: r.metric_label }, <>최종 등급별 {r.metric_label}</>)}</span>
      <svg width={W} height={H} role="img" aria-label={w('baro.mg.bxAria', {}, '등급별 지수 상자 그림')}>
        {gs.map((g, i) => {
          const b = r.by_grade[g];
          const cx = P + bw * i + bw / 2;
          return (
            <g key={g} data-testid="mg-box" data-grade={g} data-n={b.n}>
              <line x1={cx} x2={cx} y1={Y(b.min!)} y2={Y(b.max!)} stroke="#5B6470" />
              <rect x={cx - bw / 4} y={Y(b.q3!)} width={bw / 2} height={Math.max(1, Y(b.q1!) - Y(b.q3!))} fill={gradeColor(g)} fillOpacity={0.6} stroke="#1C1F24" />
              <line x1={cx - bw / 4} x2={cx + bw / 4} y1={Y(b.median!)} y2={Y(b.median!)} stroke="#1C1F24" strokeWidth={2} />
              <text x={cx} y={H - 4} fontSize={12} textAnchor="middle">{g} ({b.n})</text>
            </g>
          );
        })}
        <text x={P - 4} y={Y(hi) + 4} fontSize={12} textAnchor="end" fill="var(--muted)">{fmt(hi, 1)}</text>
        <text x={P - 4} y={Y(lo) + 4} fontSize={12} textAnchor="end" fill="var(--muted)">{fmt(lo, 1)}</text>
      </svg>
      <div className="small" data-testid="mg-test">
        {r.test ? wn('baro.mg.bxTest', { H: fmt(r.test.H, 2), p: r.test.p < 0.001 ? '< 0.001' : fmt(r.test.p, 3), e: fmt(r.test.eps2, 2), k: r.test.k, n: r.test.n, say: w(r.test.p < 0.05 ? 'baro.mg.bxSplits' : 'baro.mg.bxNoSplit', {}, '') }, <>Kruskal–Wallis H {fmt(r.test.H, 2)} · p {r.test.p < 0.001 ? '< 0.001' : fmt(r.test.p, 3)} · 효과 크기 ε² {fmt(r.test.eps2, 2)} (등급 {r.test.k}개, bar {r.test.n})
          {' '}— {r.test.p < 0.05 ? '이 지수가 등급을 가름' : '등급 간 차이 뚜렷하지 않음'}</>) : w('baro.mg.bxNoTest', {}, '검정 불가 (값이 2개 이상인 등급이 2개 미만)')}
      </div>
    </div>
  );
}


/** F7 on ③: the equipment's 초기 20층 예측력 (the same answer as ② 진단). */
function EarlyOfEquip({ eq }: { eq: string }) {
  const [d] = useAsync(() => api.compareEquip(eq, 'C').catch(() => null), [eq]);
  return d && d.available ? <EarlyLine e={d.early} /> : null;
}
