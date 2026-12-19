// rc9 '모델 맞춤 보기 (시험)' (U-215 · S8_rc9_step0_modelfit §1 · §3 · §4 · §6 — picture 판 15): one product model — ① who
// stacks it well (equipments ranked by margin · their rolls as small dots · the two groups boxed) · below, one chain from cause
// to result: ④ the phenomena compared (read only — '추정', dashed) → ③ the between-groups waterfall from the good group's mean
// down to the low group's → ② the two groups' margins back to back with the grade limits — ③ and ② on ONE margin axis. Two
// colours only (good = blue · low = orange). A press on an equipment: a small popover moves it between the groups (1 ~ 4
// each — the server reckons ② ③ ④ again) and makes it the app's pick; a double press opens 설비 요약. The numbers are the
// server's (app/eqview/modelfit.py); this file draws them (the pure layout: baro/modelfit).
import { baroTree } from './treeRef';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useResult, type Question } from '../core/results';
import { t } from '../core/terms';
import type { TargetRef } from '../core/targets/types';
import type { BodyProps } from '../core/windows/kind';
import { copyText } from '../core/platform/copy';
import { PLATE_BL, PLATE_OR } from '../lib/cardPlate';
import { GLYPH_KEYS } from '../lib/glyphs';
import { saveCardPng } from '../lib/cardPng';
import { carryCell } from './carry';
import { Glyph } from './glyphs/Glyph';
import { periodOf } from './period';
import { repAnswer, repOf } from './rep';
import { LOUD, afterStep, afterTip, bandCol, bandLayout, camIn, closureTip, firstGroups, groupsKey, groupsOf, headMiss, headNums, histBars, impactMarks, isWant0, mmdd, moveEq, moveOff, pct1, phNoneStrong, phStrong, pickState, pp, repPair, sharedAxis, sizeUnit, sortModels, spreadFracs, stepsSum,
  enLines, hoverMarks, pinBoxes, trendIn, waterfallSteps, type Answer, type Factor, type Metric, type ModelRow, type ModelsAnswer, type Move, type RankRow, type Ready, type Step, type Want } from './modelfit';

const BLUE = PLATE_BL, ORANGE = PLATE_OR, YELLOW = '#eab308', GREY = '#9AA0A6';
const METRICS: Metric[] = ['mid', 'b', 'c'];
/** (REVIEW S8-24 §3 다) the explanation lines and the reading line. */
const LINE = 14;
/** (REVIEW S8-25 §3 나: the head's numbers are what this window is read by first — 20 px bold, their words under them at 12 px) */
const NUM_PX = 20, NUM_CAP_PX = 12;

// ── the one question (the body and the detail pane's parts ask the same — the store asks it once) ──────────────────────

type Ctx = { root: string; model: string; models: string[]; eqs: string[]; metric: Metric; want: Want; q: Question | null; d: Answer | null; waiting: boolean; old: boolean };

/** The window's model (the page's equipment × model → its model name) · the distinct models among the pages. */
function modelOfProps(p: BodyProps): { root: string; model: string; models: string[] } {
  const u = p.resolved.units[0];
  const ref = u?.ref.kind === 'product' ? u.ref : null;
  const models = [...new Set((p.resolved.pages ?? []).filter((r) => r.kind === 'product').map((r) => r.id.split('|').slice(1).join('|')))];
  return { root: ref?.root ?? '', model: ref ? ref.id.split('|').slice(1).join('|') : '', models };
}
export const wantOf = (opt: Record<string, unknown>): Want => ({ size: Math.max(1, Math.min(4, Number(opt.size) || 2)), trend: opt.trend === true, cam: opt.cam === true });
const metricOf = (opt: Record<string, unknown>): Metric => (METRICS.includes(opt.metric as Metric) ? (opt.metric as Metric) : 'mid');

export function useModelfit(p: BodyProps, tag = 'mf'): Ctx {
  const { root, model, models } = modelOfProps(p);
  const eqs = p.fence.only?.eq ?? [];
  const per = periodOf(p.fence);
  const metric = metricOf(p.opt), want = wantOf(p.opt);
  const saved = { good: groupsOf(p.opt.good, model), low: groupsOf(p.opt.low, model) };
  // (the first groups by the window's options: the server's are top 2 · bottom 2 of the comparable ones — other options are
  //  reckoned here from the ranking, which does not depend on the groups: one answer first, then the groups asked)
  const [rows, setRows] = useState<{ k: string; rows: RankRow[] } | null>(null);
  const rk = `${root}|${model}|${eqs.join(',')}|${metric}|${per?.from}|${per?.to}`;
  const pre = !saved.good.length && !saved.low.length && !isWant0(want) && rows?.k === rk ? firstGroups(rows.rows, want) : null;
  const good = saved.good.length || saved.low.length ? saved.good : pre?.good ?? [], low = saved.good.length || saved.low.length ? saved.low : pre?.low ?? [];
  const q = useMemo<Question | null>(() => (model ? { what: 'eqview.modelfit', root, target: `modelfit|${model}`, cond: { model, eqs, metric, good, low, frm: per?.from ?? '', to: per?.to ?? '' } } : null),
    [root, model, eqs.join(','), metric, good.join(','), low.join(','), per?.from, per?.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = useResult(`${p.win}~${tag}`, q, 'sum');
  const d = (r.cell?.data ?? null) as Answer | null;
  useEffect(() => { if (d && !r.cell?.old && d.rows && rows?.k !== rk) setRows({ k: rk, rows: d.rows }); }, [d, rk]); // eslint-disable-line react-hooks/exhaustive-deps
  return { root, model, models, eqs, metric, want, q, d, waiting: !r.cell || r.cell.state === 'changing' || r.cell.state === 'waiting', old: !!r.cell?.old };
}

/** The basis line (1201c E3): '기준: 이 모델의 롤만으로 셈 · 설비 n(견줄 수 있음 a · 경향만 b · 가를 수 없음 c) · 기간'. */
export const basisLine = (d: Answer) => t('baro.mf.basis', { n: d.head.n_eq, a: d.head.judge, b: d.head.trend, c: d.head.cannot, from: mmdd(d.head.frm), to: mmdd(d.head.to) });

// ── the body ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

export function ModelfitBody(p: BodyProps) {
  const { opt, setOpt, report } = p;
  const c = useModelfit(p);
  const { d, model } = c;
  useEffect(() => { report?.({ line: d ? basisLine(d) : t('baro.mf.trial') }); }, [d?.head.n_eq, d?.head.judge, d?.head.trend, d?.head.cannot, d?.head.frm, d?.head.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const [hover, setHover] = useState<string | null>(null);
  const [pop, setPop] = useState<{ eq: string; x: number; y: number } | null>(null);
  const [open, setOpen] = useState(false); // (① the ones that cannot be told apart — folded at first)
  const groups = d?.groups ? { good: d.groups.good, low: d.groups.low } : { good: groupsOf(opt.good, model), low: groupsOf(opt.low, model) };
  const epRef = (eq: string): TargetRef => ({ root: c.root, kind: 'product', id: `${eq}|${model}` });
  // (§4: a press makes that equipment × this model the app's pick — the 'lead' way 비슷한 것 찾기 ③ uses: the detail pane follows)
  const pickEq = (eq: string) => { setOpt('sel', eq); const ref = epRef(eq); if (p.bound || !p.pickMany || !p.lead) p.pick(ref, {}); else { p.pickMany([ref]); p.lead(ref); } };
  const move = (eq: string, to: Move) => {
    const g = moveEq(groups, eq, to);
    setOpt('good', groupsKey(model, g.good)); setOpt('low', groupsKey(model, g.low)); setPop(null);
  };
  // (double press → 설비 요약 — an equipment window: the equipment picked, the window opened, then this model's pick again so this
  //  window stays on its model; the summary reads its equipment up from it)
  const summary = (eq: string) => {
    setPop(null);
    p.pick({ root: c.root, kind: 'eq', id: eq }, {});
    window.setTimeout(() => { p.open?.('eqsummary'); window.setTimeout(() => pickEq(eq), 0); }, 0);
  };
  const two = d?.groups ? [d.groups.good[0], d.groups.low[0]] : null;
  // ([대표 bar 3D 나란히] — REVIEW S8-24 §2: each group's first equipment that HAS a representative bar — the app's kept answer
  //  (baro/rep); the tooltip names the two used. A group with none (two shapes · few bars · not reckoned) → off, the why said per
  //  equipment of that group in the ribbon's words. The answer not read yet: on with the groups' firsts, as the ribbon's gate)
  const repAns = c.root ? repAnswer(c.root) : null;
  const repWhy = (eq: string) => { const x = repOf(repAns, epRef(eq)); if ('ref' in x) return null; return ['split', 'few', 'many', 'missing'].includes(x.why) ? x.why : 'none'; };
  const pair3d: [string | null, string | null] | null = d?.groups ? (repAns ? repPair(d.groups, (eq) => repWhy(eq) == null) : [d.groups.good[0], d.groups.low[0]]) : null;
  const off3d = d?.groups && pair3d ? (['good', 'low'] as const).map((sd, i) => (pair3d[i] ? ''
    : `${t(sd === 'good' ? 'baro.mf.good' : 'baro.mf.low')}: ${d.groups![sd].map((eq) => `${eq} — ${t(`baro.rep.why.${repWhy(eq) ?? 'none'}`)}`).join(' · ')}`)).filter(Boolean).join(' / ') : '';
  // (§4 아래 단추: the two groups' first equipments × this model as two groups — the pick, then the window (원인 분석's 넘기기 way);
  //  the kinds that take one equipment × model (영향 보기 · 만약 보기) get the low group's first)
  // (REVIEW S8-24 §3 차 (a): ④ a row pressed twice → the low group's first equipment × this model in 원인 분석 on that phenomenon —
  //  U-181's carry (the map cell's way: its rolls that showed it, its family · tab); the pick first, the window after it has landed)
  const toCause = (ph: string) => {
    const eq = d?.groups?.low[0];
    if (!eq || !p.open) return;
    pickEq(eq); carryCell(c.root, eq, model, ph);
    window.setTimeout(() => p.open?.('causean'), 0);
  };
  // (§3 차 (b): [그림으로 내보내기] — the cards' PNG (lib/cardPng, as 영향 보기 · 만약 보기): the window as it is, '시험' in the head)
  const bodyRef = useRef<HTMLDivElement>(null);
  const png = () => { if (bodyRef.current) void saveCardPng(bodyRef.current, `모델맞춤_${model}`); };
  const pass = (kind: string, both: boolean, eqs: (string | null)[] | null = two) => {
    if (!eqs || eqs.some((e) => !e)) return;
    const refs = (both ? eqs as string[] : [eqs[1] as string]).map(epRef);
    if (p.pickMany) p.pickMany(refs); else refs.forEach((x, i) => p.pick(x, i ? { ctrl: true } : {}));
    window.setTimeout(() => p.open?.(kind), 0);
  };
  return (
    <div ref={bodyRef} data-testid="modelfit-body" data-model={model} data-state={!model ? 'none' : !d ? 'wait' : d.why ?? 'ready'} style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <Head c={c} />
      {c.models.length > 1 && <div className="small muted" data-testid="modelfit-pages" style={{ padding: '2px 8px' }}>{t('baro.mf.pages', { n: c.models.length, k: Math.max(1, c.models.indexOf(model) + 1), name: model })}</div>}
      <div data-testid="modelfit-scroll" style={{ position: 'relative', flex: 1, minHeight: 0, overflow: 'auto', opacity: c.old ? 0.55 : 1, display: 'flex', flexDirection: 'column' }} onClick={() => setPop(null)}>
        {!model ? <Picker p={p} root={c.root} eqs={c.eqs} />
          : !d ? <div className="empty small" data-testid="modelfit-wait">{t('baro.mf.wait')}</div>
          : d.why === 'no_bars' ? <div className="empty small" data-testid="modelfit-empty">{t('baro.mf.noBars', { model })}</div>
          : <>
            <Band d={d} c={c} groups={groups} hover={hover} setHover={setHover} sel={String(opt.sel ?? '')} open={open} setOpen={setOpen}
              onEq={(eq, x, y) => { pickEq(eq); setPop({ eq, x, y }); }} onEq2={summary} reset={() => { setOpt('good', ''); setOpt('low', ''); }} />
            {pop && <Popover groups={groups} pop={pop} move={move} />}
            {d.why === 'one_eq' ? <div className="small muted" data-testid="modelfit-state" data-why="one_eq" style={{ padding: 10 }}>{t('baro.mf.oneEq')}</div>
              : !d.groups ? <div className="small muted" data-testid="modelfit-state" data-why="few" style={{ padding: 10 }}>{t('baro.mf.few', { n: d.head.n_eq })}</div>
              : <Chain d={d} hover={d.rows.find((r) => r.eq === hover) ?? null} factor={String(opt.factor ?? '')} setFactor={(k) => setOpt('factor', k)} onPh2={p.open ? toCause : undefined} />}
            {/* (REVIEW S8-24b §2: the picture keeps the reading line — the buttons alone are left out of it: a `display: contents`
                 wrapper (the row's layout as it was) marked `data-png-skip`) */}
            {d.groups && <div className="row small" data-testid="modelfit-buttons" style={{ flex: 'none', gap: 6, padding: '6px 8px', flexWrap: 'wrap', alignItems: 'center', borderTop: '1px solid var(--stroke-1)' }}>
              <span style={{ flex: '1 1 320px', fontSize: LINE, color: 'var(--ink)' }} data-testid="modelfit-read">{readLine(d)}</span>
              <span data-png-skip data-testid="modelfit-gos" style={{ display: 'contents' }}>
              <button type="button" className="core-btn t-body" data-testid="modelfit-go" data-kind="bar3d" aria-disabled={off3d ? true : undefined} data-off={off3d || undefined}
                data-eqs={pair3d ? pair3d.filter(Boolean).join(',') : undefined}
                title={off3d || t('baro.mf.go.bar3dTip', { a: pair3d?.[0] ?? '—', b: pair3d?.[1] ?? '—' })} style={off3d ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
                onClick={() => { if (!off3d) pass('bar3d', true, pair3d); }}>{t('baro.mf.go.bar3d')}</button>
              <button type="button" className="core-btn t-body" data-testid="modelfit-go" data-kind="fprun" title={t('baro.mf.go.both')} onClick={() => pass('fprun', true)}>{t('baro.kind.fprun')}</button>
              <button type="button" className="core-btn t-body" data-testid="modelfit-go" data-kind="partcmp" title={t('baro.mf.go.both')} onClick={() => pass('partcmp', true)}>{t('baro.mf.go.partcmp')}</button>
              <button type="button" className="core-btn t-body" data-testid="modelfit-go" data-kind="impact" title={t('baro.mf.go.low')} onClick={() => pass('impact', false)}>{t('baro.mf.go.impact')}</button>
              <button type="button" className="core-btn t-body" data-testid="modelfit-go" data-kind="whatif" title={t('baro.mf.go.low')} onClick={() => pass('whatif', false)}>{t('baro.mf.go.whatif')}</button>
              <button type="button" className="core-btn t-body" data-testid="modelfit-png" title={t('baro.mf.pngTip')} onClick={png}>{t('baro.mf.png')}</button>
              </span>
            </div>}
          </>}
      </div>
    </div>);
}

/** 모델 고르기 (REVIEW S8-24 §3 자): nothing picked — every model counted by the answer's own level rules (GET
 *  /eqview/modelfit/models — the same bars table), comparable most first. A row pressed: the explorer's pick becomes that model
 *  (its equipments × the model — the frame's pickAll, the way 비슷한 것 찾기 · 원인 분석's 넘기기 tell the tree) and this window,
 *  following the pick, draws it. */
function Picker({ p, root: root0, eqs }: { p: BodyProps; root: string; eqs: string[] }) {
  const root = root0 || (baroTree()?.shownRoot() ?? ''); // (nothing picked: no unit — the data set the explorer shows)
  const per = periodOf(p.fence);
  const q = useMemo<Question | null>(() => (root ? { what: 'eqview.modelfit.models', root, target: 'modelfit|models', cond: { eqs, frm: per?.from ?? '', to: per?.to ?? '' } } : null),
    [root, eqs.join(','), per?.from, per?.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = useResult(`${p.win}~mfpick`, q, 'sum');
  const d = (r.cell?.data ?? null) as ModelsAnswer | null;
  const rows = useMemo(() => (d ? sortModels(d.rows) : []), [d]);
  const choose = (m: ModelRow) => {
    const refs = m.eqs.map((eq) => ({ root, kind: 'product', id: `${eq}|${m.model}` }) as TargetRef);
    if (!refs.length) return;
    if (p.pickMany) p.pickMany(refs); else refs.forEach((x, i) => p.pick(x, i ? { ctrl: true } : {}));
  };
  const th = { fontWeight: 500, padding: '4px 8px', whiteSpace: 'nowrap' } as const;
  // (REVIEW S8-24b §2 ③: '견줄 수 있음' counts the camera-marked ones too — said on its head (all rows) and on each cell (that model))
  const cams = camIn(rows);
  // (REVIEW S8-25 §2 ⑤: no data set at all → one line, not an empty table or an endless wait · §3 나: 'top − bottom' a bar, the
  //  number at its end · 'B 이하 %' of the whole model · the table up to 60 % of the window's width)
  const st = pickState(root, d);
  const fr = spreadFracs(rows);
  return (
    <div data-testid="modelfit-picker" data-n={rows.length} data-state={st} style={{ padding: '8px 10px', overflow: 'auto' }}>
      <div className="row" style={{ gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}><b>{t('baro.mf.pk.title')}</b><span className="muted" style={{ fontSize: LINE }}>{t('baro.mf.pk.one')}</span></div>
      {st === 'noset' ? <div className="small muted" data-testid="modelfit-pick-noset" style={{ padding: 8, fontSize: LINE }}>{t('baro.mf.pk.noSet')}</div>
        : st === 'wait' ? <div className="small muted" style={{ padding: 8 }}>{t('baro.mf.wait')}</div>
        : st === 'none' ? <div className="small muted" style={{ padding: 8 }}>{t('baro.mf.pk.none')}</div>
        : <table className="t-body" data-testid="modelfit-pick-table" style={{ borderCollapse: 'collapse', marginTop: 6, width: '60%', minWidth: 560 }}>
          <thead><tr className="muted" style={{ textAlign: 'right' }}>
            <th style={{ ...th, textAlign: 'left' }}>{t('baro.mf.pk.model')}</th><th style={th}>{t('baro.mf.pk.n')}</th><th style={th} data-testid="modelfit-pick-judge" title={cams == null ? undefined : t('baro.mf.pk.judgeTip', { n: cams })}>{t('baro.mf.pk.judge')}</th>
            <th style={th}>{t('baro.mf.pk.trend')}</th><th style={th} data-testid="modelfit-pick-badhead" title={t('baro.mf.pk.badTip')}>{t('baro.mf.pk.bad')}</th>
            <th style={{ ...th, textAlign: 'left', width: '40%' }} title={t('baro.mf.pk.spreadTip')}>{t('baro.mf.pk.spread')}</th></tr></thead>
          <tbody>{rows.map((m, i) => { const f = fr[i];
            return <tr key={m.model} data-testid="modelfit-pick-row" data-model={m.model} data-judge={m.judge} tabIndex={0} title={t('baro.mf.pk.rowTip', { model: m.model, n: m.eqs.length })}
              style={{ borderTop: '1px solid var(--stroke-1)', cursor: 'pointer', textAlign: 'right', opacity: m.judge ? 1 : 0.6 }}
              onClick={(e) => { e.stopPropagation(); choose(m); }} onKeyDown={(e) => { if (e.key === 'Enter') choose(m); }}>
              <td style={{ padding: '4px 8px', textAlign: 'left', fontWeight: 600 }}>{m.model}</td><td style={{ padding: '4px 8px' }}>{m.n_eq}</td>
              <td style={{ padding: '4px 8px', fontWeight: 600 }} data-cam={m.judge_cam ?? undefined} title={m.judge_cam == null ? undefined : t('baro.mf.pk.judgeCam', { n: m.judge_cam })}>{m.judge}</td><td style={{ padding: '4px 8px' }}>{m.trend}</td>
              <td style={{ padding: '4px 8px', whiteSpace: 'nowrap' }} data-testid="modelfit-pick-bad" data-v={m.bad_b ?? ''}>{m.bad_b == null ? '—' : `${pct1(m.bad_b)} %`}</td>
              <td style={{ padding: '4px 8px', textAlign: 'left' }} data-testid="modelfit-pick-spread" data-v={m.spread ?? ''}>
                {f == null ? '—' : <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <div data-testid="modelfit-pick-bar" data-frac={f.toFixed(3)} style={{ flex: `0 0 ${Math.round(f * 75)}%`, minWidth: 2, height: 10, borderRadius: 2, background: GREY }} />
                  <span style={{ whiteSpace: 'nowrap' }}>{`${pp(m.spread)} %p`}</span></div>}</td></tr>; })}</tbody>
        </table>}
      <div className="muted" style={{ marginTop: 6, fontSize: LINE }}>{t('baro.mf.pk.foot')}</div>
    </div>);
}

/** The reading line — not a verdict. */
export function readLine(d: Answer): string {
  const h = headNums(d);
  if (h.diff == null) return '';
  return t(h.top2.length ? 'baro.mf.read' : 'baro.mf.readNone', { f: h.top2.join(' · '), d: pp(h.diff), a: pct1(h.badGood), b: pct1(h.badLow) });
}

/** The head: the trial mark · the name · the counts · the period · the four numbers (§3-3). */
function Head({ c }: { c: Ctx }) {
  const d = c.d;
  const h = d ? headNums(d) : null;
  // (REVIEW S8-24a §1 · S8-24b §1-3: beside the margin difference, grey — '등급 뒤 더 잃음 x %p' when |after| > 0.5 · '어긋남 y %p'
  //  when what is left of the closure is > 0.5 (headMiss) · its tooltip the whole closure's parts and the sides' shares)
  const miss = d ? headMiss(d, t) : '';
  const wf = d?.waterfall && d.waterfall.why === null ? (d.waterfall as Ready) : null;
  const missTip = wf ? closureTip(wf, t) : ''; // (the closure step's own tooltip — its parts and the sides' shares)
  return (
    <div className="row" data-testid="modelfit-head" style={{ gap: 10, padding: '6px 8px', alignItems: 'center', flexWrap: 'wrap', borderBottom: '1px solid var(--stroke-1)' }}>
      <span data-testid="modelfit-trial" title={t('baro.mf.trial')} style={{ padding: '0 6px', borderRadius: 3, border: `1px solid ${ORANGE}`, color: ORANGE, fontWeight: 600 }}>{t('baro.sim.trialMark')}</span>
      <b>{t('baro.mf.title', { model: c.model || '—' })}</b>
      {d && d.why !== 'no_bars' && <>
        <span className="core-chip t-body small" data-testid="modelfit-counts">{t('baro.mf.counts', { n: d.head.n_eq, a: d.head.judge, b: d.head.trend, c: d.head.cannot })}</span>
        <span className="core-chip t-body small">{t('baro.mf.span', { from: mmdd(d.head.frm), to: mmdd(d.head.to), r: d.head.n_rolls, b: d.head.n_bars.toLocaleString() })}</span>
        <span style={{ flex: 1 }} />
        {h && <div className="row" data-testid="modelfit-nums" data-diff={h.diff ?? ''} style={{ gap: 16, alignItems: 'flex-end' }}>
          <div className="row" style={{ gap: 8, alignItems: 'flex-start' }}>
            <Num v={h.diff == null ? '—' : `${h.diff > 0 ? '−' : '+'}${Math.abs(h.diff).toFixed(2)} %p`} k="baro.mf.num.diff" />
            {miss && <span data-testid="modelfit-head-miss" title={missTip || undefined} style={{ color: GREY, fontSize: NUM_PX, fontWeight: 700, lineHeight: 1.2, whiteSpace: 'nowrap' }}>{miss}</span>}
          </div>
          <Num v={`${pct1(h.badGood)} → ${pct1(h.badLow)} %`} k="baro.mf.num.bad" />
          <Num v={h.top2.join(' · ') || '—'} k="baro.mf.num.top" />
          <Num v={t('baro.mf.later')} k="baro.mf.num.ph" faint />
        </div>}
      </>}
    </div>);
}
const Num = ({ v, k, faint }: { v: string; k: string; faint?: boolean }) => (
  <div style={{ display: 'flex', flexDirection: 'column', opacity: faint ? 0.5 : 1 }}><b data-testid="modelfit-num" data-faint={faint ? 1 : undefined} style={{ fontSize: NUM_PX, fontWeight: 700, lineHeight: 1.2 }}>{v}</b>
    <span className="muted" data-testid="modelfit-num-cap" style={{ fontSize: NUM_CAP_PX }}>{t(k)}</span></div>);

// ── ① who stacks it well ───────────────────────────────────────────────────────────────────────────────────────────────

const LEFT = 40, H1 = 190, T1 = 22, B1 = 10;
// (a double press told by two presses on one equipment within 450 ms — the first press changes the app's pick, which may draw the
//  body again before the browser's dblclick, so the last press is kept outside the component)
let lastPress = { eq: '', at: 0 };
function Band({ d, c, groups, hover, setHover, sel, open, setOpen, onEq, onEq2, reset }: { d: Answer; c: Ctx; groups: { good: string[]; low: string[] }; hover: string | null; setHover: (e: string | null) => void;
  sel: string; open: boolean; setOpen: (v: boolean) => void; onEq: (eq: string, x: number, y: number) => void; onEq2: (eq: string) => void; reset: () => void }) {
  // (REVIEW S8-24 §3 가: the equipments spread to the window's width — a column 84 ~ 150 px, past that the band scrolls sideways)
  const box = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState(1200);
  useEffect(() => { const el = box.current; if (!el) return undefined; const ro = new ResizeObserver(() => setAvail(Math.max(360, el.clientWidth - 16))); ro.observe(el); return () => ro.disconnect(); }, []);
  const nCol = (open ? d.rows.length : d.rows.filter((r) => r.level !== 'cannot').length) + (!open && d.rows.some((r) => r.level === 'cannot') ? 1 : 0);
  const COL = bandCol(nCol, avail, LEFT);
  const L = useMemo(() => bandLayout(d.rows, groups, { colW: COL, left: LEFT, modelMid: d.head.mid, open, width: avail }), [d, groups.good.join(), groups.low.join(), open, COL, avail]); // eslint-disable-line react-hooks/exhaustive-deps
  const Y = (v: number) => T1 + (1 - (v - L.y0) / (L.y1 - L.y0)) * (H1 - T1 - B1);
  const ticks = useMemo(() => { const st = L.y1 - L.y0 > 12 ? 4 : L.y1 - L.y0 > 6 ? 2 : 1; const o: number[] = []; for (let v = Math.ceil(L.y0 / st) * st; v <= L.y1; v += st) o.push(v); return o; }, [L.y0, L.y1]);
  const asked = !!d.groups?.asked;
  const sbW = Math.min(COL - 24, 110);
  // (REVIEW S8-24 §3 사: '경향 포함' — a chip by the name of the group that holds a trend one; on its first box only)
  const chipAt = new Set<number>();
  // (검토 S8-27c ④ · 사양 §3-1: ① scrolled sideways — a group box gone out of the shown part stays pinned at that end; pressed → back to it)
  const sc = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ l: 0, w: 0 });
  useEffect(() => { const el = sc.current; if (!el) return undefined; const up = () => setView({ l: el.scrollLeft, w: el.clientWidth }); up(); el.addEventListener('scroll', up, { passive: true }); const ro = new ResizeObserver(up); ro.observe(el); return () => { el.removeEventListener('scroll', up); ro.disconnect(); }; }, []);
  const pins = L.scroll && view.w ? pinBoxes(L.boxes, view.l, view.w) : [];
  (['good', 'low'] as const).forEach((sd) => { const i = L.boxes.findIndex((x) => x.side === sd); if (i >= 0 && trendIn(d.rows, groups[sd])) chipAt.add(i); });
  return (
    <div ref={box} data-testid="modelfit-band" data-n={L.cols.length} data-cannot={L.cannot.length} data-scroll={L.scroll ? 1 : 0} data-col={COL} style={{ flex: 'none', padding: '6px 8px 2px' }}>
      <div className="row" style={{ gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <b className="small">{t('baro.mf.b1')}</b><span className="muted" style={{ fontSize: LINE }}>{t('baro.mf.b1.legend')}</span>
        <span style={{ flex: 1 }} />
        <button type="button" className="core-btn t-body" data-testid="modelfit-reset" disabled={!asked} onClick={(e) => { e.stopPropagation(); reset(); }}>{t('baro.mf.reset')}</button>
      </div>
      <div ref={sc} style={{ overflowX: 'auto' }} data-testid="modelfit-band-scroll">
        <svg width={L.w} height={H1 + 62} role="img" aria-label={t('baro.mf.b1')} data-testid="modelfit-band-svg" style={{ display: 'block' }}>
          <text x={4} y={12} fontSize={10} fill="currentColor" opacity={0.7}>{t('baro.mf.axis')}</text>
          {ticks.map((v) => <g key={v}><line x1={LEFT - 4} x2={L.w} y1={Y(v)} y2={Y(v)} stroke="currentColor" strokeOpacity={0.1} /><text x={LEFT - 6} y={Y(v) + 3} fontSize={10} textAnchor="end" fill="currentColor">{v}</text></g>)}
          {L.boxes.map((b, i) => { const col = b.side === 'good' ? BLUE : ORANGE, cx = (b.x0 + b.x1) / 2; return <g key={i} data-testid="modelfit-box" data-side={b.side}>
            <rect x={b.x0 + 2} y={T1 - 4} width={b.x1 - b.x0 - 4} height={H1 + 56 - T1} rx={6} fill={col} fillOpacity={0.1} stroke={col} strokeOpacity={0.7} />
            <text x={chipAt.has(i) ? cx - 30 : cx} y={T1 - 8} fontSize={12} fontWeight={700} textAnchor="middle" fill={col}>{t(b.side === 'good' ? 'baro.mf.good' : 'baro.mf.low')}</text>
            {chipAt.has(i) && <g data-testid="modelfit-loose" data-side={b.side}><title>{t('baro.mf.looseTip')}</title>
              <rect x={cx + 6} y={T1 - 20} width={56} height={15} rx={7.5} fill={col} fillOpacity={0.18} stroke={col} strokeOpacity={0.8} />
              <text x={cx + 34} y={T1 - 9} fontSize={10} textAnchor="middle" fill={col}>{t('baro.mf.loose')}</text></g>}</g>; })}
          {d.head.mid != null && <g><line x1={LEFT} x2={LEFT + L.cols.length * COL} y1={Y(d.head.mid)} y2={Y(d.head.mid)} stroke="currentColor" strokeOpacity={0.5} strokeDasharray="4 4" />
            <text x={LEFT + L.cols.length * COL - 2} y={Y(d.head.mid) - 3} fontSize={10} textAnchor="end" fill="currentColor" opacity={0.8}>{t('baro.mf.modelMid', { v: pct1(d.head.mid) })}</text></g>}
          {L.cols.map(({ row: r, x, side }) => {
            const col = side === 'good' ? BLUE : side === 'low' ? ORANGE : GREY, big = r.level === 'judge';
            const tip = t('baro.mf.eqTip', { eq: r.eq, mid: pct1(r.mid), lo: pct1(r.lo), hi: pct1(r.hi), r: r.n_rolls, b: r.n_bars, lv: t(`baro.mf.level.${r.level}`) });
            return <g key={r.eq} data-testid="modelfit-eq" data-eq={r.eq} data-rank={r.rank} data-side={side ?? ''} data-level={r.level} style={{ cursor: 'pointer' }}
              onMouseEnter={() => setHover(r.eq)} onMouseLeave={() => setHover(null)}
              onClick={(e) => { e.stopPropagation(); const now = Date.now(), two = lastPress.eq === r.eq && now - lastPress.at < 450; lastPress = two ? { eq: '', at: 0 } : { eq: r.eq, at: now }; if (two) onEq2(r.eq); else onEq(r.eq, x + COL / 2 - 8, H1 + 10); }}>
              <rect x={x - COL / 2 + 4} y={T1} width={COL - 8} height={H1 + 50 - T1} fill="transparent" stroke={sel === r.eq || hover === r.eq ? 'currentColor' : 'none'} strokeOpacity={sel === r.eq ? 0.5 : 0.2} rx={4} />
              <title>{tip}</title>
              {r.roll_mids.map((m, i) => <circle key={m.roll} data-testid="modelfit-roll" cx={x + ((i % 5) - 2) * 5} cy={Y(m.mid)} r={2.2} fill={col} fillOpacity={0.6}><title>{`${m.roll} · ${pct1(m.mid)} % · bar ${m.n}`}</title></circle>)}
              {r.lo != null && r.hi != null && <line x1={x} x2={x} y1={Y(r.hi)} y2={Y(r.lo)} stroke={col} strokeWidth={1.5} />}
              <circle cx={x} cy={Y(r.mid)} r={6.5} fill={big ? col : 'var(--surface-1, #fff)'} stroke={col} strokeWidth={2} />
              {r.tag && <text x={x + 16} y={T1 + 10} fontSize={11} fill="currentColor" data-testid="modelfit-tag" data-tag={r.tag}><title>{t(`baro.mf.tag.${r.tag}`)}</title>{r.tag === 'base' ? '◆' : '◇'}</text>}
              {r.cam && <g data-testid="modelfit-cam"><rect x={x - 22} y={T1 + 1} width={44} height={13} rx={6} fill={YELLOW} /><text x={x} y={T1 + 11} fontSize={9} textAnchor="middle" fill="#1f2937">{t('baro.mf.cam')}</text><title>{t('baro.mf.camTip')}</title></g>}
              <text x={x} y={H1 + 4} fontSize={12} fontWeight={600} textAnchor="middle" fill="currentColor">{r.eq}</text>
              <text x={x} y={H1 + 17} fontSize={10} textAnchor="middle" fill="currentColor" opacity={0.75}>{t('baro.mf.rb', { r: r.n_rolls, b: r.n_bars })}</text>
              <ShareBar x={x - sbW / 2} y={H1 + 22} w={sbW} s={r.share} />
              <text x={x} y={H1 + 41} fontSize={10} textAnchor="middle" fill="currentColor" data-testid="modelfit-badb" data-v={r.bad_b}>{t('baro.mf.badB', { v: pct1(r.bad_b) })}</text>
            </g>;
          })}
          {L.cannot.length > 0 && (() => { const x = L.cannotX; return <g data-testid="modelfit-cannot" style={{ cursor: 'pointer' }} onClick={(e) => { e.stopPropagation(); setOpen(true); }}>
            <rect x={x - COL / 2 + 4} y={T1} width={COL - 8} height={H1 + 50 - T1} rx={6} fill="none" stroke="currentColor" strokeOpacity={0.4} strokeDasharray="4 4" />
            {L.cannot.map((r, i) => <circle key={r.eq} cx={x - 20 + (i % 5) * 10} cy={Y(Math.min(L.y1, Math.max(L.y0, r.mid)))} r={3.5} fill="none" stroke="currentColor" strokeOpacity={0.6}><title>{`${r.eq} · ${pct1(r.mid)} %`}</title></circle>)}
            <text x={x} y={H1 + 4} fontSize={11} textAnchor="middle" fill="currentColor">{t('baro.mf.cannotN', { n: L.cannot.length })}</text>
            <text x={x} y={H1 + 30} fontSize={10} textAnchor="middle" fill="currentColor" opacity={0.75}>{t('baro.mf.unfold')}</text></g>; })()}
          {pins.map(({ i, side, at }, k) => { const col = side === 'good' ? BLUE : ORANGE, b = L.boxes[i], left = at === 'left';
            const nth = pins.filter((q, j) => j < k && q.at === at).length, px = left ? view.l + 2 + nth * 22 : view.l + view.w - 20 - nth * 22;
            return <g key={`pin${i}`} data-testid="modelfit-box-pin" data-side={side} data-at={at} style={{ cursor: 'pointer' }}
              onClick={(e) => { e.stopPropagation(); if (sc.current) sc.current.scrollLeft = Math.max(0, b.x0 - LEFT); }}>
              <title>{t(side === 'good' ? 'baro.mf.good' : 'baro.mf.low')}</title>
              <rect x={px} y={T1 - 4} width={18} height={H1 + 56 - T1} rx={6} fill={col} fillOpacity={0.25} stroke={col} strokeOpacity={0.8} />
              <text x={px + 9} y={T1 + 14} fontSize={12} fontWeight={700} textAnchor="middle" fill={col}>{left ? '◀' : '▶'}</text></g>; })}
        </svg>
      </div>
      {c.eqs.length > 0 && <div className="small muted">{t('baro.mf.eqsOnly', { n: c.eqs.length })}</div>}
    </div>);
}

/** A grade-share bar (A · B · C or worse). */
function ShareBar({ x, y, w, s }: { x: number; y: number; w: number; s: { A: number | null; B: number | null; C: number | null } }) {
  const a = (s.A ?? 0) / 100, b = (s.B ?? 0) / 100, c = (s.C ?? 0) / 100;
  return <g><title>{`A ${pct1(s.A)} · B ${pct1(s.B)} · C ${pct1(s.C)} %`}</title>
    <rect x={x} y={y} width={w} height={6} rx={2} fill="currentColor" fillOpacity={0.12} />
    <rect x={x} y={y} width={w * a} height={6} fill="currentColor" fillOpacity={0.45} />
    <rect x={x + w * a} y={y} width={w * b} height={6} fill={ORANGE} fillOpacity={0.6} />
    <rect x={x + w * (a + b)} y={y} width={w * c} height={6} fill={ORANGE} /></g>;
}

/** The small popover: [좋은 무리로] [낮은 무리로] [무리에서 뺌] — off with why (1 ~ 4 a group). */
function Popover({ groups, pop, move }: { groups: { good: string[]; low: string[] }; pop: { eq: string; x: number; y: number }; move: (eq: string, to: Move) => void }) {
  return (
    <div data-testid="modelfit-pop" data-eq={pop.eq} className="core-menu small" onClick={(e) => e.stopPropagation()}
      style={{ position: 'absolute', left: pop.x + 8, top: pop.y + 30, zIndex: 5, display: 'flex', flexDirection: 'column', gap: 2, padding: 6, borderRadius: 6, background: 'var(--surface-1, #fff)', border: '1px solid var(--stroke-1)', boxShadow: '0 4px 14px rgba(0,0,0,.25)' }}>
      <b style={{ padding: '0 4px' }}>{pop.eq}</b>
      {(['good', 'low', 'none'] as const).map((to) => { const off = moveOff(groups, pop.eq, to);
        return <button key={to} type="button" className="core-btn t-body" data-testid="modelfit-move" data-to={to} disabled={!!off} title={off ? t(off) : undefined}
          style={{ textAlign: 'left', color: to === 'good' ? BLUE : to === 'low' ? ORANGE : undefined }} onClick={() => move(pop.eq, to)}>{t(`baro.mf.move.${to}`)}</button>; })}
    </div>);
}

// ── ④ → ③ → ② ───────────────────────────────────────────────────────────────────────────────────────────────────────────

function Chain({ d, hover, factor, setFactor, onPh2 }: { d: Answer; hover: RankRow | null; factor: string; setFactor: (k: string) => void; onPh2?: (ph: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(900);
  useEffect(() => { const el = box.current; if (!el) return undefined; const ro = new ResizeObserver(() => setW(Math.max(560, el.clientWidth))); ro.observe(el); return () => ro.disconnect(); }, []);
  // (REVIEW S8-24 §3 가 · 마: wide — ④ ③② side by side filling the height left (at least 420 px) · narrow — ③② first, ④ under them)
  const wide = w >= 1400;
  return (
    <div ref={box} data-testid="modelfit-chainbox" data-wide={wide ? 1 : 0} style={{ flex: wide ? '1 0 420px' : 'none', minHeight: wide ? 420 : undefined, display: 'grid',
      gridTemplateColumns: wide ? 'minmax(340px, 0.8fr) minmax(0, 2fr)' : 'minmax(0, 1fr)', gridTemplateRows: wide ? 'minmax(0, 1fr)' : undefined, gap: 10, padding: '4px 8px' }}>
      {wide ? <><Phenomena d={d} onPh2={onPh2} /><FallAndGrade d={d} hover={hover} factor={factor} setFactor={setFactor} fill /></>
        : <><FallAndGrade d={d} hover={hover} factor={factor} setFactor={setFactor} fill={false} /><Phenomena d={d} onPh2={onPh2} /></>}
    </div>);
}

const MARK: Record<string, string> = { big: '●', small: '◐', none: '○', cannot: '—' };
const markOf = (s: string | null) => (s ? MARK[s] ?? '—' : '—');
/** ④ (rc9 — read only): the seven phenomena · hit rolls good ○ ── ● low on a 0 ~ 100 % axis · the hit rolls' middle size · the
 *  impact marks kept for the low group's equipments (one when they agree, else each named — '—' none made). Dashed — '추정';
 *  '좋은 수준으로 맞추면' · '설명되는 몫' are 0.7.1's — one line under the table (REVIEW S8-24 §3 라). */
function Phenomena({ d, onPh2 }: { d: Answer; onPh2?: (ph: string) => void }) {
  const ph = d.phenomena;
  const X = (v: number) => `${5 + v * 0.9}%`; // (the dumbbell: 0 ~ 100 % over 5 ~ 95 % of its cell)
  const grid = [0, 50, 100];
  // (REVIEW S8-25 §3 나: no row strong → said once at the top, the rows only faint — not '낮은 무리에 더 많지 않음' on every row)
  const none = !!ph && !ph.why && phNoneStrong(ph.rows);
  return (
    <div data-testid="modelfit-ph" data-why={ph?.why ?? ''} style={{ border: '1.5px dashed var(--stroke-2, #888)', borderRadius: 8, padding: 8, minWidth: 0, minHeight: 0, overflow: 'auto' }}>
      <div className="row small" style={{ gap: 8, alignItems: 'baseline' }}><b>{t('baro.mf.b4')}</b>
        <span style={{ padding: '0 6px', border: '1px dashed currentColor', borderRadius: 10 }}>{t('baro.mf.guess')}</span></div>
      {!ph || ph.why ? <div className="small muted" style={{ padding: 8 }}>{t('baro.mf.noPh')}</div> : <>
        {none && <div data-testid="modelfit-ph-none" style={{ marginTop: 4, fontSize: LINE, fontWeight: 600 }}>{t('baro.mf.ph.noneMore')}</div>}
        <table className="t-body small" style={{ borderCollapse: 'collapse', width: '100%', marginTop: 4, tableLayout: 'auto' }}>
          <thead><tr className="muted" style={{ whiteSpace: 'nowrap' }}><th style={{ textAlign: 'left', fontWeight: 500 }}>{t('baro.mf.ph.col')}</th><th style={{ fontWeight: 500, width: '46%' }} data-testid="modelfit-ph-hithead">{t('baro.mf.ph.hit')}</th>
            <th style={{ fontWeight: 500, padding: '0 6px', whiteSpace: 'nowrap' }}>{t('baro.mf.ph.size')}</th><th style={{ fontWeight: 500, padding: '0 6px', whiteSpace: 'nowrap' }}>{t('baro.mf.ph.impact')}</th><th /></tr></thead>
          <tbody>{ph.rows.map((r) => { const g = r.good.pct, l = r.low.pct;
            const marks = impactMarks(r.impact);
            // (REVIEW S8-24a §2: strong only when the low group shows it on more of its rolls — else faint, said at the row end)
            const strong = phStrong(r);
            return <tr key={r.key} data-testid="modelfit-ph-row" data-key={r.key} data-good={g ?? ''} data-low={l ?? ''} data-strong={strong ? 1 : 0}
              style={{ borderTop: '1px solid var(--stroke-1)', cursor: onPh2 ? 'pointer' : undefined, opacity: strong ? 1 : 0.45 }}
              title={onPh2 && d.groups ? t('baro.mf.ph.dbl', { eq: d.groups.low[0] }) : undefined} onDoubleClick={onPh2 ? () => onPh2(r.key) : undefined}>
              <td style={{ padding: '4px 2px', whiteSpace: 'nowrap' }}><Glyph set="ph" k={r.key} size={18} /> {t(`baro.glyph.ph.${r.key}`)}</td>
              <td style={{ padding: '4px 2px' }}><svg width="100%" height={18} style={{ display: 'block' }}><title>{t('baro.mf.ph.tip', { a: r.good.hit, b: r.good.seen, c: r.low.hit, d: r.low.seen })}</title>
                {grid.map((v) => <line key={v} x1={X(v)} x2={X(v)} y1={2} y2={16} stroke="currentColor" strokeOpacity={0.12} />)}
                <line x1={X(0)} x2={X(100)} y1={9} y2={9} stroke="currentColor" strokeOpacity={0.12} />
                {g != null && l != null && <line x1={X(g)} x2={X(l)} y1={9} y2={9} stroke="currentColor" strokeOpacity={0.6} strokeWidth={2} />}
                {g != null && <circle cx={X(g)} cy={9} r={4.5} fill="var(--surface-1, #fff)" stroke={BLUE} strokeWidth={2} />}
                {l != null && <circle cx={X(l)} cy={9} r={4.5} fill={ORANGE} />}</svg>
                <div className="muted" style={{ fontSize: 10.5, paddingLeft: '5%' }}>{`${pct1(g)} → ${pct1(l)} %`}</div></td>
              <td style={{ padding: '4px 2px', textAlign: 'center', whiteSpace: 'nowrap' }}>{r.good.size == null && r.low.size == null ? '—' : `${r.good.size == null ? '—' : pct1(r.good.size)} → ${r.low.size == null ? '—' : pct1(r.low.size)}${sizeUnit(r.key)}`}</td>
              <td style={{ padding: '4px 2px', textAlign: 'center', whiteSpace: 'nowrap' }} data-testid="modelfit-ph-impact" data-n={marks?.length ?? 0}
                title={r.impact ? Object.entries(r.impact).map(([e, x]) => `${e} ${markOf(x)}`).join(' · ') : undefined}>
                {!marks ? '—' : marks.length === 1 ? markOf(marks[0].s) : marks.map((m) => `${m.eq} ${markOf(m.s)}`).join(' · ')}</td>
              <td style={{ padding: '4px 2px', fontSize: 11, whiteSpace: 'nowrap' }} data-testid="modelfit-ph-notmore">{strong || none ? '' : t('baro.mf.ph.notMore')}</td>
            </tr>; })}
            <tr><td /><td style={{ padding: '0 2px' }}><svg width="100%" height={14} style={{ display: 'block' }} data-testid="modelfit-ph-axis">
              {grid.map((v) => <text key={v} x={X(v)} y={11} fontSize={10} textAnchor="middle" fill="currentColor" opacity={0.7}>{`${v} %`}</text>)}</svg></td><td /><td /><td /></tr>
          </tbody>
        </table>
        {/* (REVIEW S8-24b §2: the explanation lines are left out of the picture — cardPng draws a text one line only) */}
        <div className="muted" style={{ marginTop: 6, fontSize: LINE }} data-png-skip data-testid="modelfit-ph-legend">{t('baro.mf.ph.legend')}</div>
        <div style={{ marginTop: 4, opacity: 0.6, fontSize: LINE }} data-png-skip data-testid="modelfit-ph-later">{t('baro.mf.ph.share')}</div>
      </>}
    </div>);
}

/** ③ + ② on one margin axis: the waterfall from the good mean (blue line) down to the low mean (orange line) — the bars' sum
 *  is the head's margin difference (the closure a step of its own) — then the two groups' histograms back to back, their
 *  means on the same lines, the grade limits (yellow dashed — when one set holds for all) and the grade-share bars. `fill`:
 *  the plot takes the height its cell has (REVIEW S8-24 §3 가); else a fixed height. */
function FallAndGrade({ d, hover, factor, setFactor, fill }: { d: Answer; hover: RankRow | null; factor: string; setFactor: (k: string) => void; fill: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [sz, setSz] = useState({ w: 820, h: 380 });
  useEffect(() => { const el = box.current; if (!el) return undefined; const ro = new ResizeObserver(() => setSz({ w: Math.max(520, el.clientWidth), h: Math.max(300, el.clientHeight) })); ro.observe(el); return () => ro.disconnect(); }, []);
  const w = sz.w;
  const m = d.margins!, wf = d.waterfall && d.waterfall.why === null ? (d.waterfall as Ready) : null;
  const gm = m.good?.mean ?? null, lm = m.low?.mean ?? null;
  const steps = useMemo(() => (wf && gm != null ? waterfallSteps(wf, gm) : []), [wf, gm]);
  const ax = useMemo(() => sharedAxis(m, steps), [m, steps]);
  const H = fill ? sz.h : 380, T = 16, B = 104, L = 36;
  const Y = (v: number) => T + (1 - (v - ax.y0) / (ax.y1 - ax.y0)) * (H - T - B);
  const clampY = (v: number) => Y(Math.min(ax.y1, Math.max(ax.y0, v)));
  const SB = 34, SG = 6; // (② the grade-share bars: width · gap)
  const fallW = Math.round((w - L) * 0.62), gx0 = L + fallW + 20, gw = w - gx0 - (2 * SB + SG + 14), cx = gx0 + gw / 2;
  const slot = steps.length ? (fallW - 110) / steps.length : 0, X = (i: number) => L + 100 + (i + 0.5) * slot;
  const hg = histBars(m.good, m.lo, m.step, ax.y0, ax.y1), hl = histBars(m.low, m.lo, m.step, ax.y0, ax.y1);
  const ticks: number[] = []; { const st = ax.y1 - ax.y0 > 12 ? 4 : ax.y1 - ax.y0 > 6 ? 2 : 1; for (let v = Math.ceil(ax.y0 / st) * st; v <= ax.y1; v += st) ticks.push(v); }
  const lim = d.limits.limits;
  const sum = stepsSum(steps);
  const af = wf ? afterStep(wf) : null; // (S8-24b §1-2: the 'after' part drawn as its own step — null: one grey step as before)
  // (REVIEW S8-24 §3 바: 'B 이하 a % → b %' — 16 px bold, good blue · low orange; the term's words kept, its two numbers coloured)
  const bl = t('baro.mf.badLine', { a: '\u0001', b: '\u0002' }).split(/(\u0001|\u0002)/);
  const shareX = w - (2 * SB + SG) - 4;
  return (
    <div data-testid="modelfit-chain" style={{ minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <div className="row small" style={{ gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <b>{t('baro.mf.b3')}</b><span style={{ padding: '0 6px', border: '1px solid currentColor', borderRadius: 10 }}>{t('baro.mf.calc')}</span><span className="muted">{t('baro.mf.b3.one')}</span>
        <span style={{ flex: 1 }} /><b>{t('baro.mf.b2')}</b><span className="muted">{t('baro.mf.b2.one')}</span>
      </div>
      <div ref={box} style={{ position: 'relative', flex: fill ? '1 1 auto' : 'none', minHeight: fill ? 300 : undefined, height: fill ? undefined : H }}>
        <svg width={w} height={H} role="img" aria-label={t('baro.mf.b3')} data-testid="modelfit-fall" data-sum={sum.toFixed(4)} data-total={wf?.total ?? ''} data-steps={steps.length} data-y0={ax.y0} data-y1={ax.y1}
          style={{ position: 'absolute', left: 0, top: 0 }}>
          <text x={2} y={10} fontSize={10} fill="currentColor" opacity={0.7}>{t('baro.mf.axis')}</text>
          {ticks.map((v) => <g key={v}><line x1={L} x2={shareX - 6} y1={Y(v)} y2={Y(v)} stroke="currentColor" strokeOpacity={0.1} /><text x={L - 4} y={Y(v) + 3} fontSize={10} textAnchor="end" fill="currentColor">{v}</text></g>)}
          {/* the two means — from the waterfall's start · end straight to ②'s mean dots */}
          {gm != null && <g data-testid="modelfit-mean" data-side="good" data-v={gm}><line x1={L} x2={cx} y1={clampY(gm)} y2={clampY(gm)} stroke={BLUE} strokeWidth={1.2} strokeDasharray="2 3" />
            <line x1={L} x2={L + 96} y1={clampY(gm)} y2={clampY(gm)} stroke={BLUE} strokeWidth={3} /><text x={L + 2} y={clampY(gm) - 5} fontSize={12} fontWeight={700} fill={BLUE}>{t('baro.mf.goodMean', { v: pct1(gm) })}</text></g>}
          {lm != null && <g data-testid="modelfit-mean" data-side="low" data-v={lm}><line x1={steps.length ? X(steps.length - 1) : L} x2={cx} y1={clampY(lm)} y2={clampY(lm)} stroke={ORANGE} strokeWidth={2} />
            <text x={cx - 6} y={clampY(lm) + 14} fontSize={12} fontWeight={700} textAnchor="end" fill={ORANGE}>{t('baro.mf.lowMean', { v: pct1(lm) })}</text></g>}
          {!wf ? <text x={L + 70} y={H / 2} fontSize={12} fill="currentColor" data-testid="modelfit-nofactors">{t('baro.mf.noFactors')}</text>
            : steps.map((s, i) => <FallBar key={s.key} s={s} x={X(i)} w={Math.min(52, slot * 0.66)} slot={slot} Y={clampY} yLabel={H - B + 12} on={factor === s.key} onPick={() => setFactor(s.key)}
              next={i < steps.length - 1 ? X(i + 1) : null} tip={s.kind === 'closure' ? closureTip(wf, t, true) : s.kind === 'after' ? afterTip(wf, t) : undefined} />)}
          {/* ② back to back: good left (blue) · low right (orange) */}
          <line x1={cx} x2={cx} y1={T} y2={H - B} stroke="currentColor" strokeOpacity={0.3} />
          {hg.bars.map((b, i) => <rect key={`g${i}`} data-testid="modelfit-hist" data-side="good" x={cx - b.w * (gw / 2 - 4)} y={Y(b.b)} width={b.w * (gw / 2 - 4)} height={Math.max(1, Y(b.a) - Y(b.b) - 0.5)} fill={BLUE} fillOpacity={0.55}><title>{`${b.a} ~ ${b.b} % · bar ${b.n}`}</title></rect>)}
          {hl.bars.map((b, i) => <rect key={`l${i}`} data-testid="modelfit-hist" data-side="low" x={cx} y={Y(b.b)} width={b.w * (gw / 2 - 4)} height={Math.max(1, Y(b.a) - Y(b.b) - 0.5)} fill={ORANGE} fillOpacity={0.55}><title>{`${b.a} ~ ${b.b} % · bar ${b.n}`}</title></rect>)}
          {gm != null && <circle cx={cx} cy={clampY(gm)} r={4.5} fill={BLUE} />}
          {lm != null && <circle cx={cx} cy={clampY(lm)} r={4.5} fill={ORANGE} />}
          {(hg.below + hl.below > 0) && <text x={cx} y={H - B + 12} fontSize={10} textAnchor="middle" fill="currentColor" opacity={0.7}>{t('baro.mf.below', { a: hg.below, b: hl.below })}</text>}
          {lim && (['A', 'B', 'C'] as const).map((k, i) => { const v = lim[k]; if (v == null || v <= ax.y0 || v >= ax.y1) return null;
            return <g key={k} data-testid="modelfit-limit" data-k={k} data-v={v}><line x1={gx0} x2={gx0 + gw} y1={Y(v)} y2={Y(v)} stroke={YELLOW} strokeDasharray="5 4" strokeWidth={1.4} />
              <text x={gx0} y={Y(v) - 3} fontSize={10} fill={YELLOW}>{`${k} | ${['B', 'C', 'D'][i]}`}</text></g>; })}
          {(['good', 'low'] as const).map((sd, i) => { const s = m[sd]?.share; if (!s) return null; const x = shareX + i * (SB + SG), h = H - B - T;
            const col = sd === 'good' ? BLUE : ORANGE;
            const segs = ([['A', s.A, 0.35], ['B', s.B, 0.7], ['C', s.C, 1]] as const).reduce<{ k: string; v: number; y: number; hh: number; op: number }[]>((o, [k, v, op]) => {
              const y = o.length ? o[o.length - 1].y + o[o.length - 1].hh : T; o.push({ k, v: v ?? 0, y, hh: h * ((v ?? 0) / 100), op }); return o; }, []);
            return <g key={sd} data-testid="modelfit-share" data-side={sd} data-a={s.A ?? ''}><title>{`A ${pct1(s.A)} · B ${pct1(s.B)} · C ${pct1(s.C)} %`}</title>
              {segs.map((g) => <g key={g.k}><rect x={x} y={g.y} width={SB} height={g.hh} fill={col} fillOpacity={g.op} />
                {g.hh > 16 && <text data-testid="modelfit-share-n" x={x + SB / 2} y={g.y + g.hh / 2 + 4} fontSize={11} fontWeight={600} textAnchor="middle" fill={g.op < 0.5 ? 'currentColor' : '#fff'}>{`${g.k} ${Math.round(g.v)}`}</text>}</g>)}
              <text x={x + SB / 2} y={H - B + 14} fontSize={11} textAnchor="middle" fill={col}>{t(sd === 'good' ? 'baro.mf.goodS' : 'baro.mf.lowS')}</text></g>; })}
          {/* (검토 S8-27c ④ · 사양 §4: the equipment under the pointer in ② ③ — its whole spread faintly: the band lo ~ hi · each roll's
               middle (a short mark at ③'s start and across ②) · the middle line as before — the answer's numbers, nothing new) */}
          {hover && (() => { const hm = hoverMarks(hover);
            return <g data-testid="modelfit-hover" data-eq={hover.eq} data-band={hm.band ? hm.band.join(',') : ''} data-rolls={hm.rolls.length} pointerEvents="none">
              {hm.band && <rect data-testid="modelfit-hover-band" x={L} width={shareX - 6 - L} y={clampY(hm.band[1])} height={Math.max(1, clampY(hm.band[0]) - clampY(hm.band[1]))} fill="currentColor" fillOpacity={0.07} />}
              {hm.rolls.map((v, i) => <g key={i} data-testid="modelfit-hover-roll" data-v={v} stroke="currentColor" strokeOpacity={0.4}>
                <line x1={L} x2={L + 16} y1={clampY(v)} y2={clampY(v)} /><line x1={cx - gw / 4} x2={cx + gw / 4} y1={clampY(v)} y2={clampY(v)} /></g>)}
              <line x1={L} x2={shareX - 6} y1={clampY(hover.mid)} y2={clampY(hover.mid)} stroke="currentColor" strokeOpacity={0.45} strokeDasharray="1 3" />
              <text x={shareX - 8} y={clampY(hover.mid) - 3} fontSize={12} textAnchor="end" fill="currentColor" opacity={0.8}>{`${hover.eq} ${pct1(hover.mid)}`}</text></g>; })()}
          <text x={gx0 + gw / 2} y={H - 26} fontSize={16} fontWeight={700} textAnchor="middle" fill="currentColor" data-testid="modelfit-badline">
            {bl.map((x, i) => (x === '\u0001' ? <tspan key={i} fill={BLUE}>{pct1(m.good?.bad_b)}</tspan> : x === '\u0002' ? <tspan key={i} fill={ORANGE}>{pct1(m.low?.bad_b)}</tspan> : x))}</text>
        </svg>
      </div>
      {/* (REVIEW S8-24b §2: the explanation lines under ③ are left out of the picture — the head's numbers say them) */}
      {wf && <div className="muted" style={{ fontSize: LINE }} data-png-skip data-testid="modelfit-fall-foot">{t('baro.mf.fallFoot', { d: pp(wf.total) })}</div>}
      {/* (S8-24b §1-2: with the 'after' step drawn, the line says the factors close at the grade layer and what is left) */}
      {wf?.loud && <div data-testid="modelfit-loud" data-png-skip data-after={af ?? undefined} style={{ color: af != null && !(Math.abs((wf.closure ?? 0) - af) > LOUD) ? undefined : ORANGE, fontSize: LINE }}>
        {af != null ? t('baro.mf.loudAfter', { a: pp(-af, true), x: pp(Math.abs((wf.closure ?? 0) - af)) }) : t('baro.mf.loud', { x: pp(Math.abs(wf.closure ?? 0)), n: wf.off_bars })}</div>}
      {wf && wf.capped > 0 && <div className="muted" style={{ fontSize: LINE }} data-png-skip>{t('baro.mf.capped', { n: wf.capped })}</div>}
    </div>);
}

/** A step's name (one slot, two lines — REVIEW S8-24 §3 나): the factor's Korean name · '그 밖 n' · '그 밖 덜 씀' · '등급이 정해진 뒤
 *  더 잃음' (S8-24b §1-2) · '어긋남'. */
export const stepName = (s: Step) => (s.kind === 'others' ? t('baro.mf.othersN', { n: s.n }) : s.kind === 'lessOthers' ? t('baro.mf.othersLess')
  : s.kind === 'after' ? t('baro.mf.after') : s.kind === 'closure' ? t('baro.mf.closure') : s.name);
/** A long name over two lines (its words halved — the slot holds about six Korean letters a line). */
const halves = (s: string): [string, string | null] => { const w = s.split(' '); if (w.length < 2) return [s, null]; const k = Math.ceil(w.length / 2); return [w.slice(0, k).join(' '), w.slice(k).join(' ')]; };

const EN_PX = 12;
function FallBar({ s, x, w, slot, Y, yLabel, on, onPick, next, tip }: { s: Step; x: number; w: number; slot: number; Y: (v: number) => number; yLabel: number; on: boolean; onPick: () => void; next: number | null; tip?: string }) {
  const top = Y(Math.max(s.from, s.to)), bot = Y(Math.min(s.from, s.to));
  const less = s.kind === 'less' || s.kind === 'lessOthers';
  const grey = s.kind === 'closure' || s.kind === 'after'; // (S8-24b §1-2: the named step grey and solid · the rest of the closure grey and dashed)
  const col = less ? BLUE : grey ? GREY : ORANGE;
  const full = stepName(s);
  const [name, line2]: [string, string | null] = s.kind === 'after' ? halves(full) : [full, null];
  const gk = s.key.replace(/^f_/, '');
  const pick = s.kind === 'factor' || s.kind === 'less';
  const fs = slot < 84 ? 10.5 : 11.5; // (a narrow slot — the names stay in one slot, smaller)
  return (
    <g data-testid="modelfit-step" data-key={s.key} data-kind={s.kind} data-d={s.d} data-tip={tip || undefined} style={{ cursor: pick ? 'pointer' : 'default' }} onClick={(e) => { e.stopPropagation(); if (pick) onPick(); }}>
      <title>{tip || `${full}${s.en ? ` (${s.en})` : ''} · ${pp(-s.d, true)} %p`}</title>{/* (REVIEW S8-24 §3 아 · S8-24b: the closure's parts · the 'after' step's words) */}
      <rect x={x - w / 2} y={top} width={w} height={Math.max(1.5, bot - top)} fill={col} fillOpacity={less ? 0.45 : s.kind === 'closure' ? 0.15 : s.kind === 'after' ? 0.55 : s.kind === 'others' ? 0.6 : 0.9}
        stroke={on ? 'currentColor' : s.kind === 'closure' ? GREY : 'none'} strokeWidth={on ? 2 : 1} strokeDasharray={s.kind === 'closure' ? '3 3' : undefined} />
      {next != null && <line x1={x + w / 2} x2={next - w / 2} y1={Y(s.to)} y2={Y(s.to)} stroke="currentColor" strokeOpacity={0.35} />}
      <text x={x} y={top - 4} fontSize={11.5} fontWeight={600} textAnchor="middle" fill={less ? BLUE : 'currentColor'}>{pp(-s.d, true)}</text>
      {/* every step a glyph — a factor without one (and the summed · closure steps) three dots */}
      {GLYPH_KEYS.solid.includes(gk) ? <g data-testid="modelfit-step-glyph" transform={`translate(${x - 10} ${yLabel - 4})`}><Glyph set="solid" k={gk} size={20} title={false} /></g>
        : <g data-testid="modelfit-step-glyph" fill="currentColor" opacity={0.8}>{[-6, 0, 6].map((dx) => <circle key={dx} cx={x + dx} cy={yLabel + 6} r={2.2} />)}</g>}
      <text x={x} y={yLabel + 32} fontSize={fs} textAnchor="middle" fill="currentColor">{name}</text>
      {/* (검토 S8-27c ③: the English name at the 12 px floor, over two lines when wider than its slot — the neighbours ran together) */}
      {s.en && enLines(s.en, slot - 6, EN_PX).map((ln, i) => <text key={i} data-testid="modelfit-step-en" x={x} y={yLabel + 46 + i * 14} fontSize={EN_PX} textAnchor="middle" fill="currentColor" opacity={0.7}>{ln}</text>)}
      {line2 && <text x={x} y={yLabel + 46} fontSize={fs} textAnchor="middle" fill="currentColor">{line2}</text>}
    </g>);
}

// ── the detail pane (§5) ─────────────────────────────────────────────────────────────────────────────────────────────────

/** 대상: the model · the period · the equipments and their sample levels · the basis line. */
export function ModelfitTargetPart(p: BodyProps) {
  const c = useModelfit(p);
  const d = c.d;
  if (!c.model) return <div className="small muted">{t('baro.mf.pick')}</div>;
  return (
    <div className="small" data-testid="modelfit-d-target" style={{ display: 'grid', gap: 4 }}>
      <div><b>{t('baro.mf.title', { model: c.model })}</b></div>
      {d && d.why !== 'no_bars' ? <>
        <div>{t('baro.mf.span', { from: mmdd(d.head.frm), to: mmdd(d.head.to), r: d.head.n_rolls, b: d.head.n_bars.toLocaleString() })}</div>
        <div>{t('baro.mf.counts', { n: d.head.n_eq, a: d.head.judge, b: d.head.trend, c: d.head.cannot })}</div>
        <div className="muted">{basisLine(d)}</div>
        {d.groups && <div><span style={{ color: BLUE }}>{t('baro.mf.good')}</span> {d.groups.good.join(' · ')} — <span style={{ color: ORANGE }}>{t('baro.mf.low')}</span> {d.groups.low.join(' · ')}{d.groups.loose ? ` (${t('baro.mf.loose')})` : ''}</div>}
      </> : <div className="muted">{t('baro.mf.wait')}</div>}
    </div>);
}

/** 선택 항목: the equipment pressed (rolls · bars · margin · grade shares · why its mark) · the factor pressed (the two groups' use · its index). */
export function ModelfitPickedPart(p: BodyProps) {
  const c = useModelfit(p);
  const d = c.d;
  const r = d?.rows.find((x) => x.eq === String(p.opt.sel ?? '')) ?? null;
  const wf = d?.waterfall && d.waterfall.why === null ? (d.waterfall as Ready) : null;
  const f: Factor | null = wf?.factors.find((x) => x.key === String(p.opt.factor ?? '')) ?? null;
  if (!r && !f) return <div className="small muted" data-testid="modelfit-d-picked" data-state="none">{t('baro.mf.d.none')}</div>;
  return (
    <div className="small" data-testid="modelfit-d-picked" data-state="ready" style={{ display: 'grid', gap: 6 }}>
      {r && <div data-testid="modelfit-d-eq" data-eq={r.eq}>
        <b>{r.eq} · {c.model}</b> <span className="muted">{t(`baro.mf.level.${r.level}`)}</span>
        <div>{t('baro.mf.eqTip', { eq: r.eq, mid: pct1(r.mid), lo: pct1(r.lo), hi: pct1(r.hi), r: r.n_rolls, b: r.n_bars, lv: t(`baro.mf.level.${r.level}`) })}</div>
        <div>{`A ${pct1(r.share.A)} · B ${pct1(r.share.B)} · C ${pct1(r.share.C)} % · ${t('baro.mf.badB', { v: pct1(r.bad_b) })}`}</div>
        {r.tag && <div>{r.tag === 'base' ? '◆ ' : '◇ '}{t(`baro.mf.tag.${r.tag}`)}</div>}
        {r.cam && <div style={{ color: YELLOW }}>{t('baro.mf.camTip')}</div>}
      </div>}
      {f && <div data-testid="modelfit-d-factor" data-key={f.key}>
        <b>{f.name}</b>
        <div>{t('baro.mf.d.use', { g: pp(f.good), l: pp(f.low), d: pp(f.d, true), lo: pp(f.lo), hi: pp(f.hi) })}</div>
        {f.index && <div>{t('baro.mf.d.index', { g: pct1(f.index.good), l: pct1(f.index.low) })}</div>}
      </div>}
    </div>);
}

/** 결과: the four numbers · the reading line · the waterfall's table · [복사]. */
export function ModelfitResultPart(p: BodyProps) {
  const c = useModelfit(p);
  const d = c.d;
  const [said, setSaid] = useState('');
  if (!d || !d.groups || !d.margins) return <div className="small muted" data-testid="modelfit-d-result" data-state="none">{d ? t('baro.mf.d.noGroups') : t('baro.mf.wait')}</div>;
  const h = headNums(d), wf = d.waterfall && d.waterfall.why === null ? (d.waterfall as Ready) : null;
  const steps = wf && d.margins.good?.mean != null ? waterfallSteps(wf, d.margins.good.mean) : [];
  const rows: [string, string][] = steps.map((s) => [`${stepName(s)}${s.en ? ` (${s.en})` : ''}`, pp(-s.d, true)]);
  const copy = () => {
    const txt = [`${t('baro.mf.title', { model: c.model })}\t${basisLine(d)}`, `${t('baro.mf.num.diff')}\t${pp(h.diff)}`, `${t('baro.mf.num.bad')}\t${pct1(h.badGood)} → ${pct1(h.badLow)}`,
      `${t('baro.mf.num.top')}\t${h.top2.join(' · ')}`, readLine(d), ...rows.map((r) => r.join('\t')), `${t('baro.mf.d.sum')}\t${pp(-stepsSum(steps), true)}`].join('\n');
    void copyText(txt).then((r) => setSaid(r.ok ? t('baro.mf.d.copied') : t('baro.mf.d.copyFail')));
  };
  return (
    <div className="small" data-testid="modelfit-d-result" data-state="ready" data-sum={stepsSum(steps).toFixed(4)} data-diff={h.diff ?? ''} style={{ display: 'grid', gap: 4 }}>
      <div>{t('baro.mf.num.diff')}: <b>{pp(h.diff)} %p</b></div>
      <div>{t('baro.mf.num.bad')}: <b>{pct1(h.badGood)} → {pct1(h.badLow)} %</b></div>
      <div>{t('baro.mf.num.top')}: <b>{h.top2.join(' · ') || '—'}</b></div>
      <div style={{ opacity: 0.55 }}>{t('baro.mf.num.ph')}: {t('baro.mf.later')}</div>
      <div className="muted">{readLine(d)}</div>
      {rows.length > 0 && <table className="t-body" style={{ borderCollapse: 'collapse' }}><tbody>
        {rows.map(([a, b]) => <tr key={a} style={{ borderTop: '1px solid var(--stroke-1)' }}><td style={{ padding: '2px 4px' }}>{a}</td><td style={{ padding: '2px 4px', textAlign: 'right' }}>{b}</td></tr>)}
        <tr style={{ borderTop: '1px solid currentColor', fontWeight: 700 }}><td style={{ padding: '2px 4px' }}>{t('baro.mf.d.sum')}</td><td style={{ padding: '2px 4px', textAlign: 'right' }}>{pp(-stepsSum(steps), true)}</td></tr>
      </tbody></table>}
      <div className="row" style={{ gap: 6, alignItems: 'center' }}><button type="button" className="core-btn t-body" data-testid="modelfit-copy" onClick={copy}>{t('baro.mf.d.copy')}</button><span className="muted">{said}</span></div>
    </div>);
}

