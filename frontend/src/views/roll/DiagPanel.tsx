// RC6 4-6 진단 패널 (docs/RC6_DESIGN_ROLL_TREND.md 8.1 · 9.2, RC6_CAUSE_ANALYSIS.md 5): the drawer beside ③'s analysis
// tabs (width 360). ① the one-line conclusion ② the impact ③ the evidence — a line goes to its tab and bar ④ the candidates
// per side, with the estimated probability, its range and strength (evidence level 1: the sides hatched grey, "가를 수 없음")
// ⑤ the factor table, the ones ruled out folded ⑥ the data that would split them, [요청서 복사] ⑦ how far to trust it.
// A candidate or evidence line stresses its bars in every window (rtFocus). Names from the dictionary (hyp_*).
import { useState } from 'react';
import { type DiagCand, type Diagnosis, useJob } from '../../api';
import { LoadState } from '../../components/LoadState';
import { L, Lko } from '../../lib/labels';
import { useDiagnosis } from '../../lib/rollTrend';
import { useUI } from '../../store';
import { diagMarkdown, localDay, saveMarkdown } from '../../lib/diagMarkdown';
import { useOffer } from '../../shell/commandBus';
import { useWinLink } from '../../lib/winLink';
import { useWinStore, useWinWords, useWinWordsNode } from '../../lib/winStore';
import { levelColor, LEVEL_KO } from '../../lib/effect';
import { headBack, marginSegs } from './diagHead';
import { CandBar, CAND_SIDE_COLOR } from '../cause/candBar';

const SIDE_KEY: Record<string, string> = { roll: 'side_roll', equip: 'side_equip', camera: 'side_camera' };

export function DiagPanel({ diag, err = null, onRetry, onTab, onBar }: { diag: Diagnosis | null; err?: string | null; onRetry?: () => void;
  onTab: (tab: string, row?: string) => void; onBar: (uid: string) => void }) {
  const [copied, setCopied] = useState(false);
  const wn = useWinWordsNode(); // (rc8's very nodes in the old frame — its picture to the pixel)
  const wd = useWinWords(); // (걸음 13: the terms' words in a 2판 window — the server's sentences as they are (7단계); rc8's in the old frame)
  const Lk = useWinLink(); // (5단계 차례 5: a 2판 window — the window closes itself (no [닫기]), the clipboard the frame's way; the old frame: as it was)
  const job = useJob('diagnosis'); // (RC8 묶음 C: the server job's stages)
  // v0.7.0 G2: 내보내기 › Markdown 으로 = this panel's [Markdown 받기]
  useOffer('export.md', () => { if (diag) saveMarkdown(diagMarkdown(diag, (id) => Lko(`hyp_${id}`)), `진단_${diag.equip_id}_${localDay()}.md`); }, diag ? null : '진단을 계산하는 중입니다');
  if (!diag) return <aside className="diag-panel" data-testid="diag-panel"><LoadState err={err} onRetry={onRetry} compact label="진단을 계산하는 중…" job={job} /></aside>;
  const one = diag.level <= 1;
  const sides = (['roll', 'equip', 'camera'] as const).filter((s) => diag.sides[s]);
  const shown = (c: DiagCand) => c.strength === '강함' || c.strength === '보통';
  // the letter for the equipment · material people: names, never hypothesis numbers; a place not there yet left out (검토 R4-1 · R4-2)
  const reqText = () => [`[롤 경향 진단 — 더 필요한 자료] ${diag.equip_id} · ${diag.rolls.length}롤`, ...diag.requests.filter((r) => !r.received).map((r, i) => `${i + 1}. ${r.what} — ${r.why}${r.ready ? ` (넣는 곳: ${r.where})` : ''}`)].join('\n'); // (받은 것은 요청서에서 뺌)
  return (
    <aside className="diag-panel" data-testid="diag-panel" data-level={diag.level}>
      <div className="row" style={{ gap: 6 }}><b>{wd('baro.dg.title', {}, '진단')}</b><span className="muted small">{wn('baro.dg.level', { dots: `${'●'.repeat(diag.level)}${'○'.repeat(5 - diag.level)}` }, <>근거 수준 {'●'.repeat(diag.level)}{'○'.repeat(5 - diag.level)}</>)}</span>
        <button type="button" className="btn sm" style={{ marginLeft: 'auto' }} data-testid="diag-md" title={wd('baro.dg.mdTip', {}, '이 진단을 문서로(결론 → 근거 → 확인할 것 → 한계) — Markdown 파일')}
          onClick={() => saveMarkdown(diagMarkdown(diag, (id) => Lko(`hyp_${id}`)), `진단_${diag.equip_id}_${localDay()}.md`)}>{wd('baro.dg.md', {}, 'Markdown 받기')}</button>
        {!Lk.hosted && <button type="button" className="btn sm" data-testid="diag-close" onClick={() => useUI.getState().set({ diagOpen: false })}>닫기</button>}</div>
      <section data-testid="diag-head"><h4>{wd('baro.dg.h1', {}, '① 한 줄 결론')}</h4>
        <p><b>{wd('baro.dg.inside', {}, 'bar 안')}</b>: {diag.head.inside}{diag.head.rho && diag.head.rho_v == null ? ` (${diag.head.rho})` : ''} · <b>{wd('baro.dg.along', {}, '롤 방향')}</b>: {diag.head.along}</p>{/* (rc10 #31 · U-187: one line of words — the back share and the margin as bars under it) */}
        <HeadBars diag={diag} /></section>
      <section data-testid="diag-impact"><h4>{wd('baro.dg.h2', {}, '② 영향')}</h4><p>{diag.impact}</p></section>
      <section data-testid="diag-evidence"><h4>{wd('baro.dg.h3', {}, '③ 근거')}</h4>
        <ul>{diag.evidence.map((e, i) => (
          <li key={i} className={`diag-ev ${e.kind}`} data-testid="diag-ev" data-id={e.id}>
            <span className="muted">{e.id}</span> {e.link ? <button type="button" className="link" onClick={() => { if (e.link?.tab) onTab(e.link.tab, e.link.row); if (e.link?.bar) onBar(e.link.bar); }}>{e.text}</button> : e.text}
          </li>))}</ul></section>
      <section data-testid="diag-cands"><h4>{wd('baro.dg.h4', {}, '④ 후보')} — {diag.verdict}</h4>
        {sides.length === 0 && <p className="muted">{wn('baro.dg.noCand', { found: diag.found.join(', ') || wd('baro.chain.none', {}, '없음') }, <>후보 없음 — 찾은 유형: {diag.found.join(', ') || '없음'}</>)}</p>}
        {sides.map((s) => (
          <div key={s} className="diag-side" data-testid={`diag-side-${s}`}>
            <div className="row small" style={{ gap: 6 }}><b>{wd(`baro.lbl.${SIDE_KEY[s]}`, {}, Lko(SIDE_KEY[s]))}</b>
              <span className={`diag-bar${one ? ' hatched' : ''}`} style={{ ['--w' as string]: `${Math.round(diag.sides[s].p * 100)}%` }} />
              {one ? <span className="muted">{diag.trust.rolls < 1 ? wn('baro.dg.short', { a: diag.sides[s].range[0], b: diag.sides[s].range[1] }, <>견줄 롤이 모자람 · {diag.sides[s].range[0]} ~ {diag.sides[s].range[1]}</>) : wn('baro.dg.cannot', { n: diag.trust.rolls, a: diag.sides[s].range[0], b: diag.sides[s].range[1] }, <>가를 수 없음 (롤 {diag.trust.rolls}개) · {diag.sides[s].range[0]} ~ {diag.sides[s].range[1]}</>)}</span>
                : <span>{diag.sides[s].pct} ({diag.sides[s].range[0]} ~ {diag.sides[s].range[1]})</span>}</div>
            {diag.candidates.filter((c) => c.side === s && shown(c)).slice(0, 3).map((c) => <Cand key={c.id} c={c} one={one} />)}
            {diag.candidates.some((c) => c.side === s && !shown(c)) && <details className="small"><summary className="muted">{wn('baro.dg.weak', { n: diag.candidates.filter((c) => c.side === s && !shown(c)).length }, <>약함 · 배제 {diag.candidates.filter((c) => c.side === s && !shown(c)).length}개</>)}</summary>
              {diag.candidates.filter((c) => c.side === s && !shown(c)).map((c) => <Cand key={c.id} c={c} one={one} />)}</details>}
          </div>))}
        {diag.other != null && <p className="small muted">{wn('baro.dg.other', { other: diag.other, und: diag.undecided ? wd('baro.dg.undecided', { u: diag.undecided }, '') : '' }, <>그 밖의 원인 {diag.other}{diag.undecided ? ` · 아직 가르지 못한 몫 ${diag.undecided}` : ''} · 추정 확률 = 근거를 센 점수로 계산한 가능성(1점 = 두 배), 과거 빈도가 아님</>)}</p>}
        <p className="small muted" data-testid="diag-from-cause">{wn('baro.dg.fromCause', { more: (diag.families?.length ?? 0) > 1 ? wd('baro.dg.families', { n: diag.families!.length, first: diag.families![0].title }, '') : '' }, <>⑤ 원인 분석과 같은 계산{(diag.families?.length ?? 0) > 1 ? ` — 찾은 것 ${diag.families!.length}개 가운데 첫째(${diag.families![0].title}). 나머지는 ⑤ 에서` : ''}</>)}</p></section>
      <section data-testid="diag-factors"><h4>{wd('baro.dg.h5', {}, '⑤ 요인 풀이')}</h4>
        {diag.factors.length === 0 ? <p className="muted">{wd('baro.dg.noFactor', {}, '후보가 없어 풀 요인이 없음')}</p> : (
          <div className="diag-factors small">{diag.factors.filter((f) => !f.excluded).map((f) => (  // (a block per factor: six columns do not fit 360 px)
            <div key={f.id} className="diag-factor" data-testid="diag-factor">
              <div><b title={wd(`baro.lbl.hyp_${f.id}`, {}, L(`hyp_${f.id}`))}>{f.id} {wd(`baro.lbl.hyp_${f.id}`, {}, Lko(`hyp_${f.id}`))}</b> · {f.strength}</div>
              {f.quantity && <div>{wn('baro.dg.qty', { q: f.quantity }, <>물리량: {f.quantity}</>)}</div>}
              <div data-testid="diag-factor-match" title={`${f.match.join(' · ') || '—'} / ${f.against.join(' · ') || '—'}`} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{/* (rc10 #32: the words on one line — all of them in the balloon) */}
                {wn('baro.dg.match', { m: f.match.join(' · ') || '—', a: f.against.join(' · ') || '—' }, <>맞는 것: {f.match.join(' · ') || '—'} · 어긋난 것: {f.against.join(' · ') || '—'}</>)}</div>
              {f.unknown.length > 0 && <div className="muted">{wn('baro.dg.unknown', { u: f.unknown.join(' · ') }, <>판정 불가: {f.unknown.join(' · ')}</>)}</div>}
            </div>))}</div>)}
        {diag.factors.some((f) => f.excluded) && <details className="small"><summary className="muted">{wn('baro.dg.excluded', { n: diag.factors.filter((f) => f.excluded).length }, <>이미 배제한 요인 {diag.factors.filter((f) => f.excluded).length}개</>)}</summary>
          <ul>{diag.factors.filter((f) => f.excluded).map((f) => <li key={f.id}>{f.id} {wd(`baro.lbl.hyp_${f.id}`, {}, Lko(`hyp_${f.id}`))} — {f.against.join(' · ') || wd('baro.dg.lowScore', {}, '점수가 낮음')}</li>)}</ul></details>}</section>
      <section data-testid="diag-requests"><h4>{wd('baro.dg.h6', {}, '⑥ 더 필요한 자료')}</h4>
        <ol>{diag.requests.map((r) => (
          <li key={r.id} data-testid="diag-req" data-id={r.id} title={r.pairs.map((p) => p.join(' ↔ ')).join(' · ')}><b>{r.what}</b> — {r.why} {r.received ? <span className="chip ok" data-testid="diag-req-got">{wd('baro.dg.got', {}, '받음 — 결과에 반영')}</span> : <span className="muted">{wn('baro.dg.where', { w: r.where, soon: r.ready ? '' : wd('baro.dg.soon', {}, '') }, <>· 넣는 곳: {r.where}{r.ready ? '' : ' (준비 중)'}</>)}</span>}</li>))}</ol>
        {diag.requests.length > 0 && <button type="button" className="btn sm" data-testid="diag-copy" onClick={() => { if (Lk.hosted) void Lk.copy(reqText()).then(setCopied); else void navigator.clipboard?.writeText(reqText()).then(() => setCopied(true), () => setCopied(false)); }}>
          {copied ? wd('baro.dg.copied', {}, '복사함') : wd('baro.dg.copy', {}, '요청서 복사')}</button>}</section>
      <section data-testid="diag-trust"><h4>{wd('baro.dg.h7', {}, '⑦ 믿을 만한 정도')}</h4>
        <p>{wn('baro.dg.trust', { r: diag.trust.rolls, u: diag.trust.used, b: diag.trust.bars }, <>롤 {diag.trust.rolls}개 · bar {diag.trust.used} / {diag.trust.bars}개 사용</>)}</p>
        <ul>{diag.trust.limits.map((t, i) => <li key={i}>{t}</li>)}</ul></section>
    </aside>
  );
}

function Cand({ c, one = false }: { c: DiagCand; one?: boolean }) {
  const S = useWinStore(); // (5단계 차례 5: a 2판 window — the stress is the group's (Q3); the old frame: the app store)
  const wd = useWinWords(), wn = useWinWordsNode();
  const focus = S((s) => s.rtFocus);
  const key = `hyp-${c.id}`;
  return (
    <details className="diag-cand small" data-testid="diag-cand" data-id={c.id} data-strength={c.strength}>
      <summary onClick={() => S.getState().set({ rtFocus: focus?.label === key ? null : { label: key, bars: [] } })}>
        <b>{c.id}</b> {wd(`baro.lbl.hyp_${c.id}`, {}, Lko(`hyp_${c.id}`))} <CandBar p={c.p} range={c.range_p} color={CAND_SIDE_COLOR[c.side]} faint={one} words={`${c.pct} (${c.range[0]} ~ ${c.range[1]})`} />{/* (rc10 #32 · U-187: '% (lo ~ hi)' as 원인 분석's candidate bar — the range words in its balloon) */}
        {' '}{c.pct} · {c.strength} · {wn('baro.dg.counts', { s: c.support.length, o: c.oppose.length }, <>근거 {c.support.length} · 반대 {c.oppose.length}</>)}
        {c.side === 'camera' && <span className="chip">{wd('baro.dg.camera', {}, '카메라')}</span>}{c.lean && <span className="muted">{wn('baro.dg.lean', { l: c.lean }, <> · 근거 하나에 크게 기댐({c.lean})</>)}</span>}</summary>
      <div>{wn('baro.dg.cases', { c: c.cases.map((k) => `${k} ${wd(`baro.lbl.case_${k}`, {}, Lko(`case_${k}`))}`).join(' · ') }, <>관련 유형: {c.cases.map((k) => `${k} ${Lko(`case_${k}`)}`).join(' · ')}</>)}</div>
      {c.support.length > 0 && <div>{wn('baro.dg.support', { t: c.support.map((x) => x.text).join(' · ') }, <>지지: {c.support.map((x) => x.text).join(' · ')}</>)}</div>}
      {c.oppose.length > 0 && <div>{wn('baro.dg.oppose', { t: c.oppose.map((x) => x.text).join(' · ') }, <>반대: {c.oppose.map((x) => x.text).join(' · ')}</>)}</div>}
      <div className="muted">{wn('baro.dg.check', { c: c.check }, <>더 확인할 것: {c.check}</>)}</div>
    </details>
  );
}

/** ③ (and the separate chart window): the panel when [진단 열기] was pressed in this window. */
export function DiagDrawer({ eq, product, rolls, onTab, onBar }: { eq: string; product: string | null; rolls: string[]; onTab: (tab: string, row?: string) => void; onBar: (uid: string) => void }) {
  const open = useUI((s) => s.diagOpen);
  const { diag, diagErr, diagRetry } = useDiagnosis(eq, product, rolls, open && rolls.length > 0);
  return open && rolls.length ? <DiagPanel diag={diag} err={diagErr} onRetry={diagRetry} onTab={onTab} onBar={onBar} /> : null;
}

const HB_W = 160; // (rc10 #31: the head's bars — one width · the drawer is 360)

/** rc10 #31 (U-187): ①'s numbers as two small bars — 되돌아감 (head.rho_v · its words beside it) · the design margin the growth uses
 *  (margin_parts — 없음 · 작음 · 큼 · 등급 한 칸, the factor waterfall's colours) · the margin's sentence behind '자세히'. */
function HeadBars({ diag }: { diag: Diagnosis }) {
  const wd = useWinWords();
  const back = headBack(diag.head.rho_v), mp = diag.margin_parts ?? null, segs = mp && !mp.all_no_margin ? marginSegs(mp, HB_W) : null;
  if (back == null && !segs && !diag.margin_line) return null;
  const lab = { width: 92, flex: 'none' as const };
  return (
    <div data-testid="diag-head-bars" className="small" style={{ display: 'grid', gap: 3, margin: '2px 0 4px' }}>
      {back != null && <div className="row" style={{ gap: 6, alignItems: 'center' }}><span className="muted" style={lab}>{wd('baro.rt.row.rho', {}, '되돌아감')}</span>
        <svg width={HB_W} height={10} data-testid="diag-rho-bar" data-v={back} style={{ flex: 'none' }}><rect x={0} y={1} width={HB_W} height={8} rx={2} fill="currentColor" fillOpacity={0.12} />
          <rect data-testid="diag-rho-fill" x={0} y={1} width={(HB_W * back) / 100} height={8} rx={2} fill="var(--accent, #1F5FBF)" /></svg>
        <span style={{ whiteSpace: 'nowrap' }}>{back} %</span></div>}
      {segs && <div className="row" style={{ gap: 6, alignItems: 'center' }}><span className="muted" style={lab}>{wd('baro.dg.marginBar', {}, '쓴 설계 마진')}</span>
        <svg width={HB_W} height={10} data-testid="diag-margin-bar" style={{ flex: 'none' }}>
          {segs.map((g) => (g.w > 0 ? <rect key={g.k} data-testid="diag-margin-seg" data-level={g.k} data-v={g.v} x={g.x} y={1} width={g.w} height={8} fill={levelColor(g.k)} stroke="var(--surface-1)" strokeWidth={0.8}><title>{`${wd(`baro.d1.lvl.${g.k}`, {}, LEVEL_KO[g.k])} ${g.v} %`}</title></rect> : null))}</svg>
        </div>}
      {segs && <div className="row muted" data-testid="diag-margin-key" style={{ gap: 10, flexWrap: 'wrap', paddingLeft: 98 }}>{segs.filter((g) => g.v > 0).map((g) => <span key={g.k} style={{ whiteSpace: 'nowrap' }}>
        <i aria-hidden style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: levelColor(g.k), marginRight: 4 }} />{`${wd(`baro.d1.lvl.${g.k}`, {}, LEVEL_KO[g.k])} ${g.v} %`}</span>)}</div>}
      {(back != null || segs) && <div className="muted" data-testid="diag-head-read">{wd('baro.dg.headRead', {}, '읽는 법: 되돌아감 = bar 마다 처음으로 돌아가는 몫 · 마진 띠 = 자라는 양이 쓰는 설계 마진의 갈래(bar 몫)')}</div>}
      {diag.margin_line && <details data-testid="diag-margin-more"><summary className="muted" style={{ cursor: 'pointer' }}>{wd('baro.dg.marginMore', {}, '자세히 — 마진 문장')}</summary>
        <p className="small" data-testid="diag-margin">{diag.margin_line}</p></details>}
    </div>);
}
