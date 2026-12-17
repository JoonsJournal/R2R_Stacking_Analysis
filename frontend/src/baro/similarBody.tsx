// rc9 '비슷한 것 찾기 (시험)' (S8_rc9_step0_similar §0 ~ §3): one window, three tabs ([이상 bar] [찾기] [모양의 관리도]) under
// one tool row (cameras FP1 ~ FP4 · X | Y | 둘 · [찾기] only: 같은 모델 안 | 모델을 넘어). [이상 bar]: the band of '보통의 몇 배'
// (① — rolls joined · stops · restarts · bars ended short) · the far order (②) · one bar over its roll's shape (③). [찾기]:
// the common shape (eight line pictures · neighbours in blue · or in 3D as one bar) and the near order. [모양의 관리도]: the rolls' distance
// from the common shape in time order with its limit and the boundaries. The numbers are the kept parts base's (GET never
// makes it — none: [만들기], the existing job). A press picks the bar · the roll.
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ResultsContext, useResult, type Question } from '../core/results';
import { t } from '../core/terms';
import type { TargetRef } from '../core/targets/types';
import type { BodyProps } from '../core/windows/kind';
import type { BarDetail, LayerSeries } from '../api';
import { autoExaggeration, maxDeviation } from '../lib/ruler';
import Bar3D from '../views/bar/Bar3D';
import { BarTargetPart } from './barDetailParts';
import { useOldSettings } from './oldSettings';
import { RollTargetPart } from './rollDetailParts';
import { baroTree } from './treeRef';
import { bandOf, chartRead, chartTop, epochSpots, FAR_PAGE, farRows, headOf, MARK2, MARK3, mmdd, narrowRolls, nearFirst, nearLine, shapeLayers, shapeZ, signalName, toggleCam, toggleNear,
  type BarShape, type ChartAnswer, type NearAnswer, type OddAnswer, type ScoreKey, type Shape3DAnswer, type ShapesAnswer } from './similar';

const ORANGE = '#E07B00', GREY = '#9AA0A6', BLUE = '#1F5FBF';
const TABS = ['odd', 'near', 'chart'] as const;
type Ready = Extract<OddAnswer, { state: 'ready' }>;

export function SimilarBody(p: BodyProps) {
  const { resolved, opt, setOpt, win, report, pick } = p;
  const tab = (TABS as readonly string[]).includes(String(opt.tab)) ? String(opt.tab) : 'odd';
  const cams = /^[01]{4}$/.test(String(opt.cams)) && String(opt.cams) !== '0000' ? String(opt.cams) : '1111';
  const axes = ['x', 'y', 'xy'].includes(String(opt.axes)) ? String(opt.axes) : 'xy';
  const cross = String(opt.cross) === 'over' ? 'over' : 'in';
  // (S8-21 ④: [찾기] › [3D] shown — this window counts as one of the frame's 3D windows; at the limit the button says so ·
  //  back to 선 그림 (or another tab) — not counted, the canvas taken down: its WebGL context let go)
  const [as3d, setAs3d] = useState(false);
  const glFull = p.glFull ?? 0;
  useEffect(() => { if (glFull && as3d) setAs3d(false); }, [glFull, as3d]);
  const gl = tab === 'near' && as3d && !glFull;
  useEffect(() => { report?.({ line: t('baro.sim.trial'), ...(gl ? { gl: true } : {}) }); }, [gl]); // eslint-disable-line react-hooks/exhaustive-deps -- ('시험' in the head)
  const u = resolved.units[0];
  const model = u?.ref.kind === 'product' ? u.ref : null;
  const [eq, product] = (model?.id ?? '').split('|');
  const name = model ? `${eq} · ${product}` : '';
  return (
    <div data-testid="similar-body" data-tab={tab} data-group={model?.id ?? ''} style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <div className="row small" data-testid="similar-tools" style={{ gap: 6, padding: '6px 8px', alignItems: 'center', flexWrap: 'wrap', borderBottom: '1px solid var(--stroke-1)' }}>
        <span data-testid="similar-trial" title={t('baro.sim.trial')} style={{ padding: '0 6px', borderRadius: 3, border: `1px solid ${ORANGE}`, color: ORANGE, fontWeight: 600 }}>{t('baro.sim.trialMark')}</span>
        {TABS.map((k) => <button key={k} type="button" className="core-btn t-body" data-testid={`similar-tab-${k}`} aria-pressed={tab === k} style={{ fontWeight: tab === k ? 700 : 400 }} onClick={() => setOpt('tab', k)}>{t(`baro.sim.tab.${k}`)}</button>)}
        <span style={{ width: 12 }} />
        <span className="muted">{t('baro.sim.cams')}</span>
        {[0, 1, 2, 3].map((i) => <button key={i} type="button" className="core-btn t-body" data-testid="similar-cam" data-cam={i + 1} aria-pressed={cams[i] === '1'}
          style={{ opacity: cams[i] === '1' ? 1 : 0.45, fontWeight: cams[i] === '1' ? 700 : 400 }} onClick={() => setOpt('cams', toggleCam(cams, i))}>{`FP${i + 1}`}</button>)}
        <span style={{ width: 8 }} />
        {(['x', 'y', 'xy'] as const).map((a) => <button key={a} type="button" className="core-btn t-body" data-testid="similar-axis" data-axis={a} aria-pressed={axes === a} style={{ fontWeight: axes === a ? 700 : 400 }} onClick={() => setOpt('axes', a)}>{t(`baro.sim.axis.${a}`)}</button>)}
        {tab === 'near' && <><span style={{ width: 8 }} />{(['in', 'over'] as const).map((c) => <button key={c} type="button" className="core-btn t-body" data-testid="similar-cross" data-cross={c} aria-pressed={cross === c} style={{ fontWeight: cross === c ? 700 : 400 }} onClick={() => setOpt('cross', c)}>{t(`baro.sim.cross.${c}`)}</button>)}</>}
      </div>
      {(resolved.pages?.length ?? 0) > 1 && model && <div className="small muted" data-testid="similar-first" style={{ padding: '2px 8px' }}>{(resolved.cur.index ?? 0) === 0 ? t('baro.sim.first', { n: resolved.pages!.length, name }) : t('baro.sim.nth', { n: resolved.pages!.length, k: (resolved.cur.index ?? 0) + 1, name })}</div>}
      <div style={{ position: 'relative', flex: 1, minHeight: 0, overflow: 'auto' }}>
        {!model ? <div className="empty small">{t('baro.sim.pick')}</div>
          : tab === 'odd' ? <OddTab key={model.id} {...p} root={model.root} eq={eq} product={product} cams={cams} axes={axes} win={win} pick={pick} />
          : tab === 'near' ? <NearTab key={model.id} root={model.root} eq={eq} product={product} cams={cams} axes={axes} cross={cross === 'over'} win={win} pick={pick} pickMany={p.pickMany} open={p.open} marks={u?.marks ?? []}
            as3d={gl} setAs3d={setAs3d} glFull={glFull} />
          : <ChartTab key={model.id} root={model.root} eq={eq} product={product} cams={cams} axes={axes} win={win} pick={pick} marks={u?.marks ?? []} />}
      </div>
    </div>);
}

type OddProps = BodyProps & { root: string; eq: string; product: string; cams: string; axes: string };

function OddTab({ resolved, opt, setOpt, win, pick, pickMany, lead, bound, root, eq, product, cams, axes }: OddProps) {
  const marks = resolved.units[0]?.marks ?? [];
  const prev = useRef<string[]>([]);
  const rolls = useMemo(() => (prev.current = narrowRolls(marks, prev.current)), [resolved.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const key: ScoreKey = String(opt.ref) === 'ep' ? 's_ep' : 's';
  const q = useMemo<Question | null>(() => ({ what: 'eqview.similar.odd', root, target: `similar|${eq}|${product}`, cond: { eq, model: product, rolls, cams, axes } }),
    [root, eq, product, rolls.join(','), cams, axes]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = useResult(`${win}~odd`, q, 'sum');
  const d = (r.cell?.data ?? null) as OddAnswer | null;
  const markBar = marks.find((m) => m.kind === 'bar')?.id ?? (resolved.cur.ref?.kind === 'bar' ? resolved.cur.ref.id : null);
  const [sel, setSel] = useState<{ uid: string; roll: string } | null>(null);
  const results = useContext(ResultsContext);
  const [making, setMaking] = useState(false);
  const again = () => { results?.settingsChanged('eqview.similar.odd'); r.start(); };
  useEffect(() => { if (!making) return undefined; const id = window.setInterval(again, 3000); return () => window.clearInterval(id); }, [making]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (making && d?.state === 'ready') setMaking(false); }, [d?.state]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return <div className="empty small" data-testid="similar-odd" data-state="wait">{t('baro.sim.wait')}</div>;
  if (d.state === 'missing') {
    const make = () => { setMaking(true); void fetch(`/api/eqview/base/make?eps=${encodeURIComponent(`${eq}|${product}`)}&dataset=${encodeURIComponent(root)}`, { method: 'POST' }).catch(() => setMaking(false)); };
    return (
      <div className="small" data-testid="similar-odd" data-state="missing" style={{ padding: 12 }}>
        <div>{d.est_s != null ? t('baro.sim.missing', { n: d.n_rolls, s: d.est_s }) : t('baro.sim.missingNoEst', { n: d.n_rolls })}</div>
        {d.on ? <button type="button" className="core-btn t-body" data-testid="similar-make" disabled={making} style={{ marginTop: 6 }} onClick={make}>{t(making ? 'baro.sim.making' : 'baro.sim.make')}</button>
          : <div className="muted">{t('baro.sim.off')}</div>}
      </div>);
  }
  const barRoll = (uid: string) => { for (const x of d.rolls) if (x.bars.some((b) => b.uid === uid)) return x.roll; return null; };
  const cur = sel && barRoll(sel.uid) ? sel : markBar && barRoll(markBar) ? { uid: markBar, roll: barRoll(markBar)! } : null;
  // (S8-21 ① — 걸음 0 §1: a dot · a far row pressed → the app's pick IS that bar (the detail pane's '대상' names it) and the
  //  frame's '지금 묶음' — the group · its representative stay in this window's head only. Its roll told to the tree first, as
  //  the roll matrix's cell: the window keeps reading this group before that roll's bars are read.)
  const pickBar = (uid: string, roll: string) => {
    setSel({ uid, roll });
    const ref: TargetRef = { root, kind: 'bar', id: uid };
    baroTree()?.place(ref, { root, kind: 'roll', id: `${eq}|${product}|${roll}` });
    if (bound || !pickMany || !lead) pick(ref, {}); else { pickMany([ref]); lead(ref); }
  };
  const pickRoll = (roll: string) => pick({ root, kind: 'roll', id: `${eq}|${product}|${roll}` } as TargetRef, {});
  const h = headOf(d, key);
  return (
    <div data-testid="similar-odd" data-state="ready" data-bars={d.n_bars} data-over2={h.a} data-over3={h.b} style={{ padding: 8 }}>
      <div className="row" style={{ gap: 12, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <b data-testid="similar-head">{t(h.m < h.n ? 'baro.sim.headScored' : 'baro.sim.head', { n: h.n, m: h.m, a: h.a, p: h.p, b: h.b })}</b>
        <span className="small muted">{t('baro.sim.headRestart', { c: h.c })}</span>
        <span style={{ flex: 1 }} />
        {(['roll', 'ep'] as const).map((k) => <button key={k} type="button" className="core-btn t-body" data-testid="similar-ref" data-ref={k} aria-pressed={(key === 's_ep') === (k === 'ep')}
          style={{ fontWeight: (key === 's_ep') === (k === 'ep') ? 700 : 400 }} onClick={() => setOpt('ref', k)}>{t(`baro.sim.ref.${k}`)}</button>)}
      </div>
      {rolls.length > 0 && <div className="small muted">{t('baro.sim.narrowed', { n: rolls.length })}</div>}
      {d.cut && <div className="small muted" data-testid="similar-cut">{t('baro.sim.cut', { r: d.cut.n_rolls, b: d.cut.n_bars })}</div>}
      <BandPicture d={d} k={key} sel={cur?.uid ?? null} onBar={pickBar} onRoll={pickRoll} />
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.3fr)', gap: 12, marginTop: 8 }}>
        <FarTable d={d} k={key} sel={cur?.uid ?? null} onBar={pickBar} onRoll={pickRoll} />
        <Overlay root={root} eq={eq} product={product} cams={cams} axes={axes} win={win} bar={cur} label={cur ? d.rolls.find((x) => x.roll === cur.roll)?.bars.find((b) => b.uid === cur.uid)?.label ?? cur.uid : ''} />
      </div>
    </div>);
}

/** ① the band: x = bars in order (rolls joined) · y = 보통의 몇 배 (0 ~ the largest · marks 1 · 2 · 3). */
function BandPicture({ d, k, sel, onBar, onRoll }: { d: Ready; k: ScoreKey; sel: string | null; onBar: (uid: string, roll: string) => void; onRoll: (roll: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(900);
  useEffect(() => { const el = box.current; if (!el) return undefined; const ro = new ResizeObserver(() => setW(Math.max(360, el.clientWidth))); ro.observe(el); return () => ro.disconnect(); }, []);
  const b = useMemo(() => bandOf(d, k), [d, k]);
  const H = 220, L = 34, R = 8, T = 18, B = 34, shortY = H - 12;
  const X = (i: number) => L + ((i + 0.5) / Math.max(1, b.n)) * (w - L - R);
  const Y = (v: number) => T + (1 - v / b.top) * (H - T - B);
  const rad = b.n > 1500 ? 1.6 : b.n > 500 ? 2.2 : 3;
  return (
    <div ref={box} data-testid="similar-band" data-n={b.n} data-gaps={b.gaps.length} style={{ marginTop: 6 }}>
      <div className="small muted">{t('baro.sim.band')}</div>
      <svg width={w} height={H} role="img" aria-label={t('baro.sim.band')}>
        {[1, MARK2, MARK3].map((v) => <g key={v}><line x1={L} x2={w - R} y1={Y(v)} y2={Y(v)} stroke="currentColor" strokeOpacity={v === 1 ? 0.35 : 0.2} strokeDasharray={v === 1 ? undefined : '2 3'} />
          <text x={L - 4} y={Y(v) + 4} fontSize={10} textAnchor="end" fill="currentColor">{v}</text></g>)}
        <text x={L - 4} y={Y(0) + 4} fontSize={10} textAnchor="end" fill="currentColor">0</text>
        {b.rolls.map((r) => <g key={r.roll} data-testid="similar-roll" data-roll={r.roll} style={{ cursor: 'pointer' }} onClick={() => onRoll(r.roll)}>
          <line x1={X(r.at) - 0.5 * (w - L - R) / Math.max(1, b.n)} x2={X(r.at) - 0.5 * (w - L - R) / Math.max(1, b.n)} y1={T - 6} y2={H - B} stroke="currentColor" strokeOpacity={0.55} />
          <text x={X(r.at) + 2} y={T - 8} fontSize={10} fill="currentColor"><title>{r.roll}</title>{r.roll.length > 14 ? `${r.roll.slice(0, 13)}…` : r.roll}</text></g>)}
        {b.gaps.map((g) => <g key={`g${g.at}`} data-testid="similar-gap" data-at={g.at} data-min={g.min}>
          <line x1={X(g.at) - 1} x2={X(g.at) - 1} y1={T} y2={H - B} stroke={ORANGE} strokeOpacity={0.8} strokeDasharray="3 3" />
          <text x={X(g.at) + 2} y={H - B + 12} fontSize={9} fill={ORANGE}>{t('baro.sim.gap', { m: g.min })}</text></g>)}
        {b.dots.map((x) => {
          const on = x.uid === sel, tip = x.s == null ? `${x.label} · ${t('baro.sim.noScore')}` : t('baro.sim.dotTip', { label: x.label, s: x.s.toFixed(2), roll: x.roll, order: x.order + 1 });
          if (x.kind === 'short') return <text key={x.uid} data-testid="similar-short" x={X(x.i)} y={shortY} fontSize={9} textAnchor="middle" fill="currentColor" style={{ cursor: 'pointer' }} onClick={() => onBar(x.uid, x.roll)}><title>{tip}</title>✕</text>;
          if (x.kind === 'none') return null;
          const c = x.over ? ORANGE : GREY;
          return <circle key={x.uid} data-testid="similar-dot" data-uid={x.uid} data-over={x.over ? 1 : 0} cx={X(x.i)} cy={Y(x.s!)} r={on ? rad + 2 : rad}
            fill={x.layersOff ? 'none' : c} stroke={on ? BLUE : x.restart ? 'currentColor' : x.layersOff ? c : 'none'} strokeWidth={on ? 2 : x.restart ? 1.2 : 1}
            style={{ cursor: 'pointer' }} onClick={() => onBar(x.uid, x.roll)}><title>{tip}{x.restart ? ` · ${t('baro.sim.mark.restart')}` : ''}{x.layersOff ? ` · ${t('baro.sim.mark.layers')}` : ''}</title></circle>;
        })}
      </svg>
      <div className="small muted">{t('baro.sim.bandLegend')}</div>
    </div>);
}

/** ② the far order: 20 rows + 더 보기 — 이름 · 몇 배 · 롤 · 차례 · 쉼 · 표지. */
function FarTable({ d, k, sel, onBar, onRoll }: { d: Ready; k: ScoreKey; sel: string | null; onBar: (uid: string, roll: string) => void; onRoll: (roll: string) => void }) {
  const rows = useMemo(() => farRows(d, k), [d, k]);
  const [n, setN] = useState(FAR_PAGE);
  const shown = rows.slice(0, n);
  return (
    <div data-testid="similar-far" data-n={rows.length}>
      <div className="small" style={{ fontWeight: 600 }}>{t('baro.sim.far')}</div>
      <table className="t-body small" style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead><tr>{['name', 'times', 'roll', 'order', 'gap', 'marks'].map((c) => <th key={c} style={{ textAlign: 'left', padding: '2px 4px', fontWeight: 500 }}>{t(`baro.sim.col.${c}`)}</th>)}</tr></thead>
        <tbody>{shown.map((x) => (
          <tr key={x.uid} data-testid="similar-far-row" data-uid={x.uid} aria-current={x.uid === sel || undefined} style={{ cursor: 'pointer', borderTop: '1px solid var(--stroke-1)', fontWeight: x.uid === sel ? 700 : 400 }} onClick={() => onBar(x.uid, x.roll)}>
            <td style={{ padding: '2px 4px' }}>{x.label || x.uid}</td>
            <td style={{ padding: '2px 4px', color: x.score >= MARK2 ? ORANGE : undefined }}>{x.score.toFixed(2)}</td>
            <td style={{ padding: '2px 4px' }}><span className="core-link" onClick={(e) => { e.stopPropagation(); onRoll(x.roll); }}>{x.roll}</span></td>
            <td style={{ padding: '2px 4px' }}>{x.order + 1}</td>
            <td style={{ padding: '2px 4px' }}>{x.gap != null && x.gap >= 1 ? Math.round(x.gap) : ''}</td>
            <td style={{ padding: '2px 4px' }}>{[x.restart && t('baro.sim.mark.restart'), x.layers_off && t('baro.sim.mark.layers'), String(x.status).toLowerCase() === 'ng' && t('baro.sim.mark.ng')].filter(Boolean).join(' · ')}</td>
          </tr>))}</tbody>
      </table>
      {rows.length > n && <button type="button" className="core-link t-body" data-testid="similar-more" onClick={() => setN(n + FAR_PAGE)}>{t('baro.sim.more', { n: rows.length - n })}</button>}
    </div>);
}

/** ③ one bar's eight signals (orange) over its roll's shape (grey) and 25 ~ 75 % band — x = the bar's place 0 ~ 100 %. */
function Overlay({ root, eq, product, cams, axes, win, bar, label }: { root: string; eq: string; product: string; cams: string; axes: string; win: string; bar: { uid: string; roll: string } | null; label: string }) {
  const q = useMemo<Question | null>(() => (bar ? { what: 'eqview.similar.bar', root, target: `similar|${bar.uid}`, cond: { eq, model: product, roll: bar.roll, uid: bar.uid, cams, axes } } : null),
    [root, eq, product, bar?.uid, bar?.roll, cams, axes]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = useResult(`${win}~bar`, q, 'sum');
  const d = (r.cell?.data ?? null) as BarShape | null;
  if (!bar) return <div className="small muted" data-testid="similar-overlay" data-state="none">{t('baro.sim.overlayNone')}</div>;
  if (!d) return <div className="small muted" data-testid="similar-overlay" data-state="wait">{t('baro.sim.wait')}</div>;
  if (d.state !== 'ready') return <div className="small muted" data-testid="similar-overlay" data-state={d.state}>{t(d.state === 'missing' ? 'baro.sim.overlayMissing' : 'baro.sim.noScore')}</div>;
  return (
    <div data-testid="similar-overlay" data-state="ready" data-uid={d.uid}>
      <div className="small" style={{ fontWeight: 600 }}>{t('baro.sim.overlay', { label })}</div>
      {!d.P_roll && <div className="small muted">{t('baro.sim.overlayFew')}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 4 }}>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((s) => <Small key={s} name={signalName(s)} x={d.x[s]} mid={d.P_roll?.[s] ?? null} lo={d.band?.[0]?.[s] ?? null} hi={d.band?.[1]?.[s] ?? null} />)}
      </div>
      <div className="small muted">{t('baro.sim.overlayLegend')}</div>
    </div>);
}

function Small({ name, x, mid, lo, hi }: { name: string; x: number[] | null; mid: number[] | null; lo: number[] | null; hi: number[] | null }) {
  const W = 150, H = 70, P = 4;
  if (!x) return <div className="small muted" data-testid="similar-sig" data-on={0} style={{ opacity: 0.45 }}>{name}</div>;
  const all = [x, mid, lo, hi].filter((a): a is number[] => !!a).reduce<number[]>((acc, a) => acc.concat(a), []);
  const y0 = all.reduce((a, b) => Math.min(a, b), Infinity), y1 = all.reduce((a, b) => Math.max(a, b), -Infinity), sp = y1 - y0 || 1; // (K-1: no spread call)
  const X = (i: number, n: number) => P + (i / Math.max(1, n - 1)) * (W - 2 * P);
  const Y = (v: number) => H - P - ((v - y0) / sp) * (H - 2 * P);
  const path = (a: number[]) => a.map((v, i) => `${i ? 'L' : 'M'}${X(i, a.length).toFixed(1)},${Y(v).toFixed(1)}`).join('');
  const area = lo && hi ? `${path(hi)}${lo.map((v, i) => ({ v, i })).reverse().map(({ v, i }) => `L${X(i, lo.length).toFixed(1)},${Y(v).toFixed(1)}`).join('')}Z` : null;
  return (
    <div data-testid="similar-sig" data-on={1}>
      <div className="small">{name}</div>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ height: H }} role="img" aria-label={name}>
        {area && <path d={area} fill={GREY} fillOpacity={0.25} stroke="none" />}
        {mid && <path d={path(mid)} fill="none" stroke={GREY} strokeWidth={1.5} />}
        <path d={path(x)} fill="none" stroke={ORANGE} strokeWidth={1.5} />
      </svg>
    </div>);
}

// ---- §2 [찾기] --------------------------------------------------------------------------------------------------------------

const NEIGH = ['#5B9BFF', '#9CC6FF', '#2E6FE0'] as const; // (the neighbours over the common shape — blue, three shades · dashes)
const NEIGH_DASH = [undefined, '4 2', '1 2'] as const;
const PLATE = '#22262B'; // (the common shape's plate — dark, so its white line reads in either theme)

type NearProps = { root: string; eq: string; product: string; cams: string; axes: string; cross: boolean; win: string; pick: BodyProps['pick']; pickMany?: BodyProps['pickMany']; open?: BodyProps['open']; marks?: { kind: string; id: string }[];
  /** [3D] shown (the body's — counted by the frame) · the frame's 3D windows at the limit (that number · 0: room) */ as3d: boolean; setAs3d: (v: boolean) => void; glFull: number };

/** §2 [찾기]: left — the group's common shape (eight small line pictures, white line + 25 ~ 75 % band) with up to three
 *  neighbours from the table in blue · [선 그림 | 3D] (3D: §4 — the common shape as one bar); right — the groups by 꼴 거리 (d ÷ the larger
 *  noise floor — a bar up to 3 ×) · 닮음 r · 크기 비 · rolls; the groups left out grey at the end. A row pressed: in or out
 *  of the overlay · pressed twice: 성분 비교 with this group and that one (the pick, then the window — as 원인 분석's 넘기기). */
function NearTab({ root, eq, product, cams, axes, cross, win, pick, pickMany, open, marks = [], as3d, setAs3d, glFull }: NearProps) {
  const q = useMemo<Question | null>(() => ({ what: 'eqview.similar.near', root, target: `similar|${eq}|${product}`, cond: { eq, model: product, cams, axes, cross } }), [root, eq, product, cams, axes, cross]);
  const r = useResult(`${win}~near`, q, 'sum');
  const d = (r.cell?.data ?? null) as NearAnswer | null;
  const [n, setN] = useState(FAR_PAGE);
  const [sel, setSel] = useState<string[] | null>(null); // (null: not pressed yet — the nearest three, S8-21 ⑤-b)
  if (!d) return <div className="empty small" data-testid="similar-near" data-state="wait">{t('baro.sim.wait')}</div>;
  if (d.state === 'missing') return <div className="small" data-testid="similar-near" data-state="missing" style={{ padding: 12 }}>{d.est_s != null ? t('baro.sim.missing', { n: d.n_rolls, s: d.est_s }) : t('baro.sim.missingNoEst', { n: d.n_rolls })}</div>;
  if (d.me.why) return <div className="small" data-testid="similar-near" data-state="me" style={{ padding: 12 }}>{t('baro.sim.meWhy', { why: t(`baro.sim.left.${d.me.why}`) })}</div>;
  const line = nearLine(d), top = d.near.reduce((m, x) => Math.max(m, x.times ?? 0), MARK3), shown = d.near.slice(0, n);
  const keyOf = (e: string, m: string) => `${e}|${m}`;
  const toParts = (e: string, m: string) => {
    if (!open) return;
    const refs: TargetRef[] = [{ root, kind: 'product', id: keyOf(eq, product) }, { root, kind: 'product', id: keyOf(e, m) }];
    if (pickMany) pickMany(refs); else refs.forEach((x, i) => pick(x, i ? { ctrl: true } : {}));
    window.setTimeout(() => open('partcmp'), 0); // (after the pick has landed — 원인 분석's toWhatif: opened in the same tick it saw the old pick)
  };
  const cell = { padding: '2px 6px' } as const;
  const shownSel = (sel ?? nearFirst(d.near)).filter((k) => d.near.some((x) => keyOf(x.eq, x.model) === k));
  return (
    <div data-testid="similar-near" data-state="ready" data-n={d.near.length} style={{ padding: 8, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.15fr)', gap: 12, alignItems: 'start' }}>
      <div data-testid="similar-shape-side">
        <div className="row small" style={{ gap: 4, alignItems: 'center', marginBottom: 4 }}>
          {([false, true] as const).map((v) => (v && glFull ? <span key="gl" className="small muted" data-testid="similar-gl-full" data-n={glFull}>{t('baro.sim.glFull', { n: glFull })}</span>
            : <button key={String(v)} type="button" className="core-btn t-body" data-testid="similar-shape-view" data-view={v ? '3d' : 'line'} aria-pressed={as3d === v}
              style={{ fontWeight: as3d === v ? 700 : 400 }} onClick={() => setAs3d(v)}>{t(v ? 'baro.sim.view.3d' : 'baro.sim.view.line')}</button>))}
        </div>
        {as3d ? <Shape3D root={root} eq={eq} product={product} win={win} near={shownSel[0] ?? null}
            roll={marks.filter((m) => m.kind === 'roll' && m.id.startsWith(`${eq}|${product}|`)).map((m) => m.id.split('|').slice(2).join('|'))[0] ?? null} />
          : <ShapePanel root={root} eq={eq} product={product} cams={cams} axes={axes} win={win} sel={shownSel} />}
      </div>
      <div>
        <div className="small" data-testid="similar-floor" data-one={(d.me.n_rolls ?? 0) <= 1 ? 1 : 0}>{(d.me.n_rolls ?? 0) <= 1 ? t('baro.sim.floorOne') /* (S8-21 ⑤-b: its own floor is 0 — the times use the other group's: max(f_A, f_B)) */
          : t('baro.sim.floor', { f: d.me.floor != null ? d.me.floor.toFixed(2) : '—' })}</div>
        <table className="t-body small" style={{ borderCollapse: 'collapse', width: '100%', marginTop: 4 }}>
          <thead><tr>{['eq', 'model', 'times', 'r', 'size', 'rolls'].map((c) => <th key={c} style={{ ...cell, textAlign: 'left', fontWeight: 500 }}>{t(`baro.sim.ncol.${c}`)}</th>)}</tr></thead>
          <tbody>
            {shown.map((x) => {
              const k = keyOf(x.eq, x.model), si = shownSel.indexOf(k);
              return (
                <tr key={k} data-testid="similar-near-row" data-eq={x.eq} data-model={x.model} data-times={x.times ?? ''} data-sel={si >= 0 ? si + 1 : 0} title={t('baro.sim.nearHint')}
                  style={{ cursor: 'pointer', borderTop: '1px solid var(--stroke-1)', background: si >= 0 ? 'rgba(91, 155, 255, 0.14)' : undefined }}
                  onClick={(e) => { if (e.detail > 1) return; setSel((s) => toggleNear((s ?? nearFirst(d.near)).filter((y) => d.near.some((z) => keyOf(z.eq, z.model) === y)), k)); }}
                  onDoubleClick={() => toParts(x.eq, x.model)}>
                  <td style={cell}>{si >= 0 && <span style={{ display: 'inline-block', width: 10, height: 3, background: NEIGH[si], verticalAlign: 'middle', marginRight: 4 }} />}{x.eq}</td><td style={cell}>{x.model}</td>
                  <td style={{ ...cell, minWidth: 140 }}>{x.times == null ? '—' : <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <svg width={80} height={10} aria-hidden><rect x={0} y={1} width={80 * Math.min(1, x.times / top)} height={8} fill={x.times >= MARK3 ? GREY : BLUE} fillOpacity={0.7} />
                      {[1, MARK2, MARK3].map((v) => <line key={v} x1={(80 * v) / top} x2={(80 * v) / top} y1={0} y2={10} stroke="currentColor" strokeOpacity={0.5} />)}</svg>{x.times.toFixed(2)}</span>}</td>
                  <td style={cell}>{x.r == null || !Number.isFinite(x.r) ? '—' : x.r.toFixed(2)}</td><td style={cell}>{x.size == null || !Number.isFinite(x.size) ? '—' : x.size.toFixed(2)}</td><td style={cell}>{x.n_rolls ?? ''}</td>
                </tr>);
            })}
            {d.left.map((x) => (
              <tr key={`l${x.eq}|${x.model}`} data-testid="similar-near-left" data-why={x.why} style={{ opacity: 0.5, borderTop: '1px solid var(--stroke-1)' }}>
                <td style={cell}>{x.eq}</td><td style={cell}>{x.model}</td><td style={cell} colSpan={3}>{t(`baro.sim.left.${x.why}`)}</td><td style={cell}>{x.n_rolls ?? ''}</td>
              </tr>))}
          </tbody>
        </table>
        {d.near.length > n && <button type="button" className="core-link t-body" onClick={() => setN(n + FAR_PAGE)}>{t('baro.sim.more', { n: d.near.length - n })}</button>}
        {!d.near.length && <div className="small muted">{t('baro.sim.nearNone')}</div>}
        <div className="small" data-testid="similar-near-line" style={{ marginTop: 6 }}>
          {line.first && `${t('baro.sim.nearest', { x: line.first.times!.toFixed(2), eq: line.first.eq, model: line.first.model })} · `}{t('baro.sim.sameEq', { n: line.sameEq })}
          {d.missing.length > 0 && ` · ${t('baro.sim.noBase', { n: d.missing.length })}`}
        </div>
        <div className="small muted">{t('baro.sim.nearHint')}</div>
      </div>
    </div>);
}

/** §4 공통 모양 3D: the common shape's 40 cells stacked as one bar in the existing Bar3D (height = the middle layer count when
 *  the layer thickness is known · the exaggeration the usual auto) — its design frame borrowed from the bar nearest the
 *  common shape (the answer's uid). A chosen roll of this group (a pick) — else the first neighbour from the table — is laid
 *  over in faint rings (만약 보기's [지금 | 가정]: Bar3D `before`). One 3D panel, inside this tab. */
function Shape3D({ root, eq, product, win, near, roll }: { root: string; eq: string; product: string; win: string; near: string | null; roll: string | null }) {
  const q = useMemo<Question | null>(() => ({ what: 'eqview.base.shape', root, target: `similar|${eq}|${product}`, cond: { eq, model: product, roll: roll ?? '' } }), [root, eq, product, roll]);
  const [ne, nm] = near && !roll ? near.split('|') : [null, null];
  const qn = useMemo<Question | null>(() => (ne && nm ? { what: 'eqview.base.shape', root, target: `similar|${ne}|${nm}`, cond: { eq: ne, model: nm, roll: '' } } : null), [root, ne, nm]);
  const d = (useResult(`${win}~shape3d`, q, 'sum').cell?.data ?? null) as Shape3DAnswer | null;
  const dn = (useResult(`${win}~shape3dn`, qn, 'sum').cell?.data ?? null) as Shape3DAnswer | null;
  const uid = d?.state === 'ready' ? d.uid : null;
  const [det, setDet] = useState<BarDetail | null>(null);
  useEffect(() => { // (the design frame · layer thickness of a bar of this group — the 3D's size; nothing of its layers is drawn)
    if (!uid) return;
    let live = true; setDet(null);
    fetch(`/api/bar?dataset=${encodeURIComponent(root)}&uid=${encodeURIComponent(uid)}`).then((r) => (r.ok ? r.json() : null)).then((j) => { if (live) setDet(j as BarDetail | null); }).catch(() => {});
    return () => { live = false; };
  }, [root, uid]);
  const settings = useOldSettings(); // (the 3D waits for the analysis settings as the Bar 3D window and 만약 보기 M1 do — S7-190 §3)
  const three = useMemo(() => {
    if (!d || d.state !== 'ready' || !det || settings.k !== 'ready') return null;
    const L = shapeLayers(d.corners, d.cams);
    const over = roll ? d.roll : dn?.state === 'ready' ? dn.corners : null;
    const B = over ? shapeLayers(over, d.cams) : null;
    if (!L) return null;
    const fake: BarDetail = { ...det, uid: `shape|${eq}|${product}`, label: '', layers: L as LayerSeries, cams: null, margin: null, mode: 'all', dummy: 0 };
    const exag = autoExaggeration(Math.max(maxDeviation(L.d), B ? maxDeviation(B.d) : 0), 2 * det.nominal.a_um);
    const spec = { label: '', unit: '', diverging: false, values: Float64Array.from(L.layer_idx.map((k) => k / L.n)), vmax: 1, note: '' }; // (the cells' order — bottom pale, top dark)
    return { fake, spec, before: (B as LayerSeries | null), exag, z: shapeZ(d.n_layers, d.bins, det.nominal.layer_thickness_um) };
  }, [d, dn, det, roll, eq, product, settings.k]);
  if (!d) return <div className="small muted" data-testid="similar-shape3d" data-state="wait">{t('baro.sim.wait')}</div>;
  if (d.state === 'missing') return <div className="small muted" data-testid="similar-shape3d" data-state="missing">{t('baro.sim.missingNoEst', { n: d.n_rolls })}</div>;
  if (d.state === 'none') return <div className="small muted" data-testid="similar-shape3d" data-state="none">{t('baro.sim.meWhy', { why: t(`baro.sim.left.${d.why ?? 'few'}`) })}</div>;
  const overName = roll ? (d.roll ? t('baro.sim.s3.roll', { roll }) : null) : dn?.state === 'ready' ? t('baro.sim.s3.near', { eq: dn.eq, model: dn.model }) : null;
  return (
    <div data-testid="similar-shape3d" data-state={three ? 'ready' : 'wait'} data-exag={three?.exag ?? ''} data-over={overName ? (roll ? 'roll' : 'near') : ''} data-n-layers={d.n_layers ?? ''}>
      <div className="small" style={{ fontWeight: 600 }}>{t('baro.sim.s3.head', { n: d.n_bars ?? 0 })}</div>
      {three ? <div style={{ height: 300, position: 'relative' }}><Bar3D mini detail={three.fake} before={three.before} beforeColor={FAINT} colorSpec={three.spec}
        exaggeration={three.exag} zScale={three.z} glWords={(k, f) => { const x = t(k); return x === k ? f : x; }} /></div>
        : <div className="small muted">{uid ? t('baro.sim.wait') : t('baro.sim.s3.noFrame')}</div>}
      <div className="small" style={{ color: 'var(--text-2)' }}>
        {t('baro.sim.s3.foot', { x: three?.exag ?? '—', n: d.n_layers != null ? Math.round(d.n_layers) : '—' })}
        {overName && <div data-testid="similar-shape3d-over"><span style={{ display: 'inline-block', width: 14, height: 2, background: FAINT, verticalAlign: 'middle', marginRight: 4 }} />{overName}</div>}
        {roll && !d.roll && <div className="muted">{t('baro.sim.s3.rollNone', { roll })}</div>}
      </div>
    </div>);
}
const FAINT = '#8FB8F0'; // (the frame laid over — faint blue, the neighbours' colour family)

/** §2 ④ the common shape: eight small line pictures (white line + 25 ~ 75 % band on a dark plate) · the chosen neighbours in blue. */
function ShapePanel({ root, eq, product, cams, axes, win, sel }: { root: string; eq: string; product: string; cams: string; axes: string; win: string; sel: string[] }) {
  const q = useMemo<Question | null>(() => ({ what: 'eqview.similar.shapes', root, target: `similar|${eq}|${product}`, cond: { eq, model: product, others: sel, cams, axes } }),
    [root, eq, product, sel.join(','), cams, axes]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = useResult(`${win}~shapes`, q, 'sum');
  const d = (r.cell?.data ?? null) as ShapesAnswer | null;
  if (!d) return <div className="small muted" data-testid="similar-shapes" data-state="wait">{t('baro.sim.wait')}</div>;
  if (d.state === 'missing') return <div className="small muted" data-testid="similar-shapes" data-state="missing">{t('baro.sim.missingNoEst', { n: d.n_rolls })}</div>;
  if (d.state === 'none') return <div className="small muted" data-testid="similar-shapes" data-state="none">{t('baro.sim.meWhy', { why: t(`baro.sim.left.${d.why ?? 'few'}`) })}</div>;
  // (the overlay's colours follow the table's order of picking — the answer gives the others in the order asked)
  const others = sel.map((k) => d.others.find((o) => `${o.eq}|${o.model}` === k)).filter((o): o is NonNullable<typeof o> => !!o);
  return (
    <div data-testid="similar-shapes" data-state="ready" data-others={others.length}>
      <div className="small" style={{ fontWeight: 600 }}>{t('baro.sim.shapeHead', { n: d.me.n_bars ?? 0, r: d.me.n_rolls ?? 0 })}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 4 }}>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((s) => <ShapeSmall key={s} name={signalName(s)} mid={d.me.P_ep[s]} lo={d.me.band?.[0]?.[s] ?? null} hi={d.me.band?.[1]?.[s] ?? null}
          others={others.map((o) => o.P_ep[s])} />)}
      </div>
      {others.length > 0 && <div className="small" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>{others.map((o, i) => <span key={`${o.eq}|${o.model}`} data-testid="similar-shape-other">
        <span style={{ display: 'inline-block', width: 14, height: 3, background: NEIGH[i], verticalAlign: 'middle', marginRight: 4 }} />{o.eq} · {o.model}</span>)}</div>}
      {d.missing.length > 0 && <div className="small muted">{t('baro.sim.shapeMissingOthers', { n: d.missing.length })}</div>}
      <div className="small muted">{t('baro.sim.shapeLegend')}</div>
    </div>);
}

function ShapeSmall({ name, mid, lo, hi, others }: { name: string; mid: number[] | null; lo: number[] | null; hi: number[] | null; others: (number[] | null)[] }) {
  const W = 150, H = 70, P = 4;
  if (!mid) return <div className="small muted" data-testid="similar-shape-sig" data-on={0} style={{ opacity: 0.45 }}>{name}</div>;
  const all = [mid, lo, hi].concat(others).filter((a): a is number[] => !!a).reduce<number[]>((acc, a) => acc.concat(a), []);
  const y0 = all.reduce((a, b) => Math.min(a, b), Infinity), y1 = all.reduce((a, b) => Math.max(a, b), -Infinity), sp = y1 - y0 || 1; // (K-1: no spread call)
  const X = (i: number, n: number) => P + (i / Math.max(1, n - 1)) * (W - 2 * P);
  const Y = (v: number) => H - P - ((v - y0) / sp) * (H - 2 * P);
  const path = (a: number[]) => a.map((v, i) => `${i ? 'L' : 'M'}${X(i, a.length).toFixed(1)},${Y(v).toFixed(1)}`).join('');
  const area = lo && hi ? `${path(hi)}${lo.map((v, i) => ({ v, i })).reverse().map(({ v, i }) => `L${X(i, lo.length).toFixed(1)},${Y(v).toFixed(1)}`).join('')}Z` : null;
  return (
    <div data-testid="similar-shape-sig" data-on={1}>
      <div className="small">{name}</div>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ height: H, background: PLATE, borderRadius: 2 }} role="img" aria-label={name}>
        {area && <path d={area} fill="#FFFFFF" fillOpacity={0.18} stroke="none" />}
        <path d={path(mid)} fill="none" stroke="#FFFFFF" strokeWidth={1.6} />
        {others.map((o, i) => (o ? <path key={i} d={path(o)} fill="none" stroke={NEIGH[i % NEIGH.length]} strokeWidth={1.4} strokeDasharray={NEIGH_DASH[i % NEIGH_DASH.length]} /> : null))}
      </svg>
    </div>);
}

// ---- §3 [모양의 관리도] -----------------------------------------------------------------------------------------------------

type ChartReady = Extract<ChartAnswer, { state: 'ready' }>;

/** §3: the group's rolls in time order — each one's distance from the common shape as '가운데 롤의 몇 배' · the limit (middle +
 *  4.45 × MAD — five rolls or more) · the camera periods' and maintenance records' boundaries · the rolls outside in a table ·
 *  a point pressed: that roll picked (the [이상 bar] tab narrows to it). The reading line is not a verdict. */
function ChartTab({ root, eq, product, cams, axes, win, pick, marks }: { root: string; eq: string; product: string; cams: string; axes: string; win: string; pick: BodyProps['pick']; marks: { kind: string; id: string }[] }) {
  const q = useMemo<Question | null>(() => ({ what: 'eqview.similar.chart', root, target: `similar|${eq}|${product}`, cond: { eq, model: product, cams, axes } }), [root, eq, product, cams, axes]);
  const r = useResult(`${win}~chart`, q, 'sum');
  const d = (r.cell?.data ?? null) as ChartAnswer | null;
  const picked = narrowRolls(marks, []);
  if (!d) return <div className="empty small" data-testid="similar-chart" data-state="wait">{t('baro.sim.wait')}</div>;
  if (d.state === 'missing') return <div className="small" data-testid="similar-chart" data-state="missing" style={{ padding: 12 }}>{d.est_s != null ? t('baro.sim.missing', { n: d.n_rolls, s: d.est_s }) : t('baro.sim.missingNoEst', { n: d.n_rolls })}</div>;
  if (d.why === 'few_bars' || d.why === 'flat' || d.why === 'few') return <div className="small" data-testid="similar-chart" data-state={d.why} style={{ padding: 12 }}>
    {d.why === 'few' ? t('baro.sim.chart.one', { n: d.n_shaped ?? d.rolls.length }) : t(d.why === 'flat' ? 'baro.sim.chart.flat' : 'baro.sim.chart.fewBars')}</div>;
  const pickRoll = (roll: string) => pick({ root, kind: 'roll', id: `${eq}|${product}|${roll}` } as TargetRef, {});
  const rd = chartRead(d);
  return (
    <div data-testid="similar-chart" data-state="ready" data-rolls={d.rolls.length} data-out={d.n_out} data-limit={d.limit ?? ''} style={{ padding: 8 }}>
      <div className="small" style={{ fontWeight: 600 }}>{t('baro.sim.chart.title')}</div>
      <div className="small" data-testid="similar-chart-read">
        {d.few ? t('baro.sim.chart.few') : rd.n ? t('baro.sim.chart.read', { n: rd.n, last: rd.last || '—' }) : t('baro.sim.chart.readNone')}
        {rd.shift && <> — <b>{t('baro.sim.chart.shift', { at: mmdd(rd.shift.at) })}</b></>}
      </div>
      <ChartPicture d={d} picked={picked} onRoll={pickRoll} />
      <OutTable d={d} picked={picked} onRoll={pickRoll} />
    </div>);
}

function ChartPicture({ d, picked, onRoll }: { d: ChartReady; picked: string[]; onRoll: (roll: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(900);
  useEffect(() => { const el = box.current; if (!el) return undefined; const ro = new ResizeObserver(() => setW(Math.max(360, el.clientWidth))); ro.observe(el); return () => ro.disconnect(); }, []);
  const n = d.rolls.length, top = chartTop(d), spots = useMemo(() => epochSpots(d.rolls, d.epochs), [d]);
  const H = 300, L = 34, R = 10, T = 26, B = 62, plotB = H - B;
  const X = (i: number) => L + ((i + 0.5) / Math.max(1, n)) * (w - L - R);
  const Y = (v: number) => T + (1 - v / top) * (plotB - T);
  const step = top <= 8 ? 1 : Math.ceil(top / 6);
  const ticks: number[] = [];
  for (let v = 0; v <= top; v += step) ticks.push(v);
  const every = Math.max(1, Math.ceil(n / Math.max(1, (w - L - R) / 46)));
  const nMax = d.rolls.reduce((a, x) => Math.max(a, x.n ?? 0), 1), stripT = plotB + 22, stripH = H - 4 - stripT;
  const segs: string[] = [];
  let cur = '';
  d.rolls.forEach((x, i) => { if (x.times == null) { if (cur) segs.push(cur); cur = ''; return; } cur += `${cur ? 'L' : 'M'}${X(i).toFixed(1)},${Y(x.times).toFixed(1)}`; });
  if (cur) segs.push(cur);
  const word = (e: { source: string; how: string }) => (e.source === 'epoch' ? t('baro.sim.chart.epoch') : t(e.how === 'camera' ? 'baro.sim.chart.rec.camera' : 'baro.sim.chart.rec.maintenance'));
  return (
    <div ref={box} data-testid="similar-chart-pic" data-epochs={spots.length} style={{ marginTop: 6 }}>
      <svg width={w} height={H} role="img" aria-label={t('baro.sim.chart.title')}>
        {ticks.map((v) => <g key={v}><line x1={L} x2={w - R} y1={Y(v)} y2={Y(v)} stroke="currentColor" strokeOpacity={v === 1 ? 0.5 : 0.1} />
          <text x={L - 4} y={Y(v) + 4} fontSize={10} textAnchor="end" fill="currentColor">{v}</text></g>)}
        {d.limit != null && <g data-testid="similar-chart-limit"><line x1={L} x2={w - R} y1={Y(d.limit)} y2={Y(d.limit)} stroke={ORANGE} strokeDasharray="4 3" strokeWidth={1.4} />
          <text x={w - R - 2} y={Y(d.limit) - 3} fontSize={10} textAnchor="end" fill={ORANGE}>{t('baro.sim.chart.limit', { v: d.limit.toFixed(2) })}</text></g>}
        {d.mid != null && <text x={L + 4} y={Y(1) - 3} fontSize={9} fill="currentColor" fillOpacity={0.7}>{t('baro.sim.chart.mid', { um: d.mid.toFixed(2) })}</text>}
        {spots.map((e, k) => <g key={`${e.at}${k}`} data-testid="similar-chart-epoch" data-source={e.source} data-at={e.at}>
          <line x1={X(e.pos)} x2={X(e.pos)} y1={T - 12} y2={plotB} stroke="currentColor" strokeOpacity={0.6} strokeDasharray="2 3" />
          <text x={X(e.pos) + 2} y={T - 14 + (k % 2) * 10} fontSize={9} fill="currentColor"><title>{`${word(e)} · ${e.at}${e.memo ? ` · ${e.memo}` : ''}`}</title>{word(e)} {mmdd(e.at)}</text></g>)}
        {segs.map((p, k) => <path key={k} d={p} fill="none" stroke="currentColor" strokeOpacity={0.55} strokeWidth={1.2} />)}
        {d.rolls.map((x, i) => {
          if (x.times == null) return null;
          const on = picked.includes(x.roll);
          const tip = t('baro.sim.chart.tip', { roll: x.roll, date: x.t0 ? x.t0.slice(0, 10) : t('baro.sim.chart.noTime'), s: x.times.toFixed(2), n: x.n ?? 0 });
          return <g key={x.roll} data-testid="similar-chart-dot" data-roll={x.roll} data-out={x.out ? 1 : 0} style={{ cursor: 'pointer' }} onClick={() => onRoll(x.roll)}>
            <circle cx={X(i)} cy={Y(x.times)} r={x.out ? 4 : 3} fill={x.out ? ORANGE : GREY} stroke={on ? BLUE : 'none'} strokeWidth={on ? 2.2 : 0}><title>{tip}</title></circle>
            {x.out && <text x={X(i)} y={Y(x.times) - 7} fontSize={9} textAnchor="middle" fill={ORANGE}>{x.roll.length > 12 ? `${x.roll.slice(0, 11)}…` : x.roll}</text>}</g>;
        })}
        {d.rolls.map((x, i) => (i % every === 0 && x.t0 ? <text key={`t${x.roll}`} x={X(i)} y={plotB + 14} fontSize={9} textAnchor="middle" fill="currentColor">{mmdd(x.t0)}</text> : null))}
        <text x={L - 4} y={stripT + stripH - 1} fontSize={9} textAnchor="end" fill="currentColor" fillOpacity={0.7}>{t('baro.sim.chart.bars')}</text>
        {d.rolls.map((x, i) => { const h = Math.max(1, (stripH * (x.n ?? 0)) / nMax), bw = Math.max(1, Math.min(14, ((w - L - R) / Math.max(1, n)) * 0.7));
          return <rect key={`b${x.roll}`} data-testid="similar-chart-bars" x={X(i) - bw / 2} y={stripT + stripH - h} width={bw} height={h} fill={GREY} fillOpacity={0.6}><title>{`${x.roll} · bar ${x.n ?? 0}`}</title></rect>; })}
      </svg>
      <div className="small muted">{t('baro.sim.chart.legend')}</div>
    </div>);
}

/** The rolls outside the limit: 롤 · 몇 배 · 날짜 · bar 수 · 앞 경계부터(일) — a row pressed: that roll. */
function OutTable({ d, picked, onRoll }: { d: ChartReady; picked: string[]; onRoll: (roll: string) => void }) {
  const rows = d.rolls.filter((x) => x.out);
  const cell = { padding: '2px 6px' } as const;
  return (
    <div data-testid="similar-chart-out" data-n={rows.length} style={{ marginTop: 8 }}>
      <div className="small" style={{ fontWeight: 600 }}>{t('baro.sim.chart.outHead')}</div>
      {!rows.length ? <div className="small muted">{t(d.few ? 'baro.sim.chart.few' : 'baro.sim.chart.outNone')}</div>
        : <table className="t-body small" style={{ borderCollapse: 'collapse' }}>
          <thead><tr>{['roll', 'times', 'date', 'bars', 'since'].map((c) => <th key={c} style={{ ...cell, textAlign: 'left', fontWeight: 500 }}>{t(`baro.sim.ccol.${c}`)}</th>)}</tr></thead>
          <tbody>{rows.map((x) => (
            <tr key={x.roll} data-testid="similar-chart-out-row" data-roll={x.roll} style={{ cursor: 'pointer', borderTop: '1px solid var(--stroke-1)', fontWeight: picked.includes(x.roll) ? 700 : 400 }} onClick={() => onRoll(x.roll)}>
              <td style={cell}>{x.roll}</td><td style={{ ...cell, color: ORANGE }}>{x.times != null ? x.times.toFixed(2) : '—'}</td><td style={cell}>{x.t0 ? x.t0.slice(0, 10) : '—'}</td>
              <td style={cell}>{x.n ?? ''}</td><td style={cell} title={x.since_at ?? ''}>{x.since != null ? x.since.toFixed(1) : '—'}</td>
            </tr>))}</tbody>
        </table>}
    </div>);
}

/** The detail pane's '대상' (S8-21 ① — 걸음 0 §1): the bar pressed here (the app's pick · this window's mark) by its name label,
 *  as a Bar window says it — none pressed: the roll windows' 롤 요약 of the group. */
export function SimilarTargetPart(p: BodyProps) {
  const u = p.resolved.units[0];
  const m = u?.marks.find((x) => x.kind === 'bar') ?? (p.resolved.cur.ref?.kind === 'bar' ? p.resolved.cur.ref : null);
  if (u && m) return <BarTargetPart key={m.id} {...p} resolved={{ ...p.resolved, units: [{ ...u, ref: m, marks: [] }], pages: [] }} />;
  return <RollTargetPart {...p} />;
}
