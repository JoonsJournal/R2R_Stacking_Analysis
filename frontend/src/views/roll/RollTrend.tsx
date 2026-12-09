// RC6 4-1 ③ 롤 경향 탭 (docs/RC6_MULTIWINDOW.md 3, RC6_DESIGN_ROLL_TREND.md 9.2): the roll-trend analyzer's main picture
// with the bars across — on the analysis tabs' common bar axis (a bar at the same x as on the FP run chart), thin rows
// stacked as the Datum trend: per mode (이동 MD · CD, 간격 Δx · Δy, 회전 · 전단, 사다리꼴) or per camera signal a point per
// bar with its error bar (growth slope µm/100층 = the now-layer colour, start value µm = the bar-start colour, or both),
// the trend line and the change point (dashed), the bars left out grey; below, ρ at each bar boundary, the jitter and
// the parity difference, the type band and the outlier row. Click = that bar, drag = a bar range (the state line),
// double click = ④, the zoom key + wheel = the shared zoom. GET /equipments/{eq}/roll-trend.
import { RefBand, type RefBands, type RefQ } from '../../lib/band';
import { ChartTools } from '../../components/ChartTools';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { type RollTrendRoll, type RtLine, type RtRow } from '../../api';
import { BarAxisHead } from '../../components/BarAxisHead';
import { LoadState } from '../../components/LoadState';
import { PositionLine } from '../../components/PositionLine';
import { AXIS_L, AXIS_R, type BarAxis } from '../../lib/barAxis';
import { barHref, fmt } from '../../lib/format';
import { GlyphPlain } from '../../components/GlyphPlain';
import { GLYPH_KEYS } from '../../lib/glyphs';
import { keyName } from '../../lib/interaction';
import { L, Lko } from '../../lib/labels';
import { useLinkPointer, useLinkSpanFollow, useWinLink } from '../../lib/winLink';
import { useWinStore, useWinWords, useWinWordsNode } from '../../lib/winStore';
import { useWinRt } from '../../lib/winRt';
import { useWinView } from '../../lib/winView';
import { barPointMenu, barSpanMenu } from '../../lib/chartMenus';
import { useAppNav } from '../../lib/nav';
import { LAYER, NONE_COLOR, WARNING_RED } from '../../lib/palette';
import { levelColor, marginWords } from '../../lib/effect';
import { useRowHeight } from '../../lib/rowHeight';
import { EffectLegend } from '../../components/EffectLegend';
import { useAxisNav, useRollAxis } from '../../lib/useRollAxis';
import { useSessionState } from '../../lib/viewState';
import { condText } from '../../lib/rollTrend';
import { DiagLine } from '../../components/DiagLine';
import { currentDataset, useJob } from '../../api';
import { fitDomain } from '../../lib/valueFit';

const MODE_ROWS = ['Tx', 'Ty', 'Sx', 'Sy', 'rot', 'shear', 'Kx', 'Ky'];
/** RC7 3-3: each row's value axis set by hand (Shift + wheel) — none = fitted to the bars shown (80 %); [값 맞춤] clears them. */
const VDom = createContext<{ dom: Record<string, [number, number]>; set: (k: string, d: [number, number] | null) => void; clear?: () => void;
  menu?: (uid: string, x: number, y: number) => boolean; hasSel?: () => boolean; clearSel?: () => void; span?: () => [string, string] | null }>({ dom: {}, set: () => {} }); // (RC7 3-4: the rows' menu · Esc; RC8 B: the span)
type Value = 'g' | 'd' | 'both';
type Pt = { uid: string; v: number | null; se: number | null; used: boolean };
type Ln = { a: string; b: string; y0: number; y1: number };
type Cp = { at: string; before: number; after: number; from: string; to: string };
const OUT_MARK: Record<string, string> = { start: '▲', slope: '◆', shape: '●', jitter: '■' };
const OUT_NAME: Record<string, string> = { start: '시작값', slope: '기울기', shape: '모양', jitter: '흔들림' };

/** The chosen rolls' bars in the axis order, each with its roll's series index. */
function flat(rolls: RollTrendRoll[]) {
  const out: { uid: string; label: string; r: number; i: number }[] = [];
  rolls.forEach((ro, r) => ro.series?.uids.forEach((u, i) => out.push({ uid: u, label: ro.series!.labels[i], r, i })));
  return out;
}

/** 5단계 차례 5 걸음 4: what a 2판 window gives — the view · the value · the lines (the window's options; rc8's buttons not
 *  drawn there). The condition, the trend and the diagnosis come through `useWinRt` (the group's — shared with the FP run
 *  chart), the store through `useWinStore`, the channels through `useWinLink`; the old frame: rc8's own, as they were. */
export type TrendGiven = { view: 'modes' | 'cams'; value: Value; show: Record<string, boolean> };

export type TrendAction = { id: string; at: string; kind: string; memo: string; before: string[]; after: string[] };

export function RollTrend({ eq, product, rolls, selUid, onBar, given, refBands, actions }: {
  eq: string; product: string | null; rolls: string[]; selUid?: string | null; onBar?: (uid: string) => void; given?: TrendGiven;
  /** 7-나 R3: the same equipment × model's other rolls (ctx.band) — a band behind each row. */ refBands?: RefBands | null;
  /** 7-나 R7: the equipment's records between the drawn rolls (ctx.action) — the rolls before · after each. */ actions?: TrendAction[] | null;
}) {
  const RT = useWinRt(eq, product, rolls);
  const { d, cond, outliers, diag, diagErr, diagRetry } = RT;
  const err = RT.err ?? null, retry = RT.retry ?? (() => {});
  const setRtCond = RT.set, dropBars = RT.drop;
  const S = useWinStore(), Lk = useWinLink(), V = useWinView();
  const wn = useWinWordsNode(); // (rc8's very nodes in the old frame — its picture to the pixel)
  const wd = useWinWords(); // (5단계 차례 5 걸음 13: the terms' words in a 2판 window — rc8's in the old frame)
  const unitW = (u: string) => { const m = /^µm\/(\d+)층$/.exec(u); return m ? wd('baro.mg.unitPer', { n: m[1] }, u) : u; };
  const open = (u: string) => (Lk.look ? Lk.look(u) : nav(barHref(u))); // (2판: the detail pane — U-43; the old frame: ④)
  const anim = (sp: { from: [string, number]; to: [string, number] }) => { Lk.anim?.open({ eq, product, rolls, sel: null, dataset: V.dataset ?? currentDataset() }, sp); };
  const [vdom, setVdom] = useState<Record<string, [number, number]>>({});
  // (5단계 차례 5 걸음 7: a 2판 window's 전체 범위 · 값 맞춤 — the frame's commands; the old frame: ChartTools' buttons)
  useEffect(() => { Lk.handle({ 'trend.full': () => { S.getState().set({ rollZoom: null }); }, 'trend.valueFit': () => { setVdom({}); } }); }, [Lk, S]);
  const axisTool = S((st) => st.axisTool);
  const menuRef = useRef<{ menu: (uid: string, x: number, y: number) => boolean; hasSel: () => boolean; clearSel: () => void } | null>(null);
  const vdomCtx = useMemo(() => ({ dom: vdom, set: (k: string, v: [number, number] | null) => setVdom((m) => { const n = { ...m }; if (v) n[k] = v; else delete n[k]; return n; }), clear: () => setVdom({}),
    menu: (uid: string, x: number, y: number) => menuRef.current?.menu(uid, x, y) ?? false, hasSel: () => menuRef.current?.hasSel() ?? false, clearSel: () => menuRef.current?.clearSel(), span: () => spanRef.current }), [vdom]);
  const spanRef = useRef<[string, string] | null>(null);
  const focus = S((s) => s.rtFocus);
  const nav = useAppNav();
  const onlyOut = cond.out === 'only';
  const { axis, box } = useRollAxis(eq, product, rolls);
  const [view0, setView] = useSessionState<'modes' | 'cams'>('roll', 'rt.view', 'modes');
  const [value0, setValue] = useSessionState<Value>('roll', 'rt.value', 'g');
  const [show0, setShow] = useSessionState<Record<string, boolean>>('roll', 'rt.show', { line: true, cp: true, err: true });
  const view = given ? given.view : view0, value = given ? given.value : value0, show = given ? given.show : show0;
  const [span, setSpan] = useState<[string, string] | null>(null);
  const letGo = useLinkSpanFollow(Lk, span, setSpan); // (RC8 묶음 B · U-7: the one selection's span — let go everywhere)
  spanRef.current = span;
  const bars = useMemo(() => (d ? flat(d.rolls) : []), [d]);
  const job = useJob('rolltrend'); // (RC8 묶음 C)
  if (!rolls.length) return <div className="empty small">③ 매트릭스에서 롤을 고르세요</div>;
  if (!d || !axis) return <div ref={box}><LoadState err={err} onRetry={retry} label="롤 경향을 계산하는 중…" compact job={job} /></div>;
  const names = view === 'modes' ? MODE_ROWS : Object.keys(d.rolls.find((r) => r.series)?.series?.cams ?? {});
  const refTip = refBands ? wd('baro.rt.refTip', { r: refBands.rolls, b: refBands.bars }, `설비 × 모델의 보통 — 다른 롤 ${refBands.rolls} · bar ${refBands.bars} 의 가운데 · 25 ~ 75 % · 5 ~ 95 %`) : '';
  const acts: ActMark[] = (actions ?? []).map((x) => { const of = (rs: string[]) => bars.filter((b) => rs.includes(d.rolls[b.r].roll)).map((b) => b.uid);
    return { id: x.id, before: of(x.before), after: of(x.after), tip: wd('baro.rt.actTip', { at: x.at.replace('T', ' ').slice(0, 16), kind: wd(`baro.eqtimeline.rk.${x.kind}`, {}, x.kind), memo: x.memo ? ` — ${x.memo}` : '' }, `${x.at.replace('T', ' ').slice(0, 16)} ${wd(`baro.eqtimeline.rk.${x.kind}`, {}, x.kind)}${x.memo ? ` — ${x.memo}` : ''} · 회색 = 앞 롤의 가운데 · 파랑 = 뒤 롤의 가운데`) }; })
    .filter((m) => m.before.length && m.after.length);
  const rowOf = (ro: RollTrendRoll, k: string): RtRow | undefined => (view === 'modes' ? ro.series?.rows[k] : ro.series?.cams[k]);
  const pts = (k: string, key: 'g' | 'd'): Pt[] => bars.map((b) => {
    const s = d.rolls[b.r].series!, row = rowOf(d.rolls[b.r], k);
    return { uid: b.uid, v: onlyOut && !outliers.has(b.uid) ? null : row?.[key][b.i] ?? null, se: key === 'g' ? row?.se[b.i] ?? null : null, used: s.used[b.i] };
  });
  const lines = (k: string, key: 'g' | 'd'): { ln: Ln[]; cp: Cp[] } => {
    const ln: Ln[] = [], cp: Cp[] = [];
    d.rolls.forEach((ro) => {
      const s = ro.series, l: RtLine | undefined = rowOf(ro, k)?.[key === 'g' ? 'g_line' : 'd_line'];
      if (!s || !l) return;
      if (l.line) ln.push({ a: s.uids[l.line.from], b: s.uids[l.line.to], y0: l.line.y0, y1: l.line.y1 });
      if (l.cp) cp.push({ at: s.uids[l.cp.at], before: l.cp.before, after: l.cp.after, from: s.uids[0], to: s.uids[s.uids.length - 1] });
    });
    return { ln, cp };
  };
  const name = (k: string) => (view === 'modes' ? wd(`baro.lbl.rtmode_${k}`, {}, Lko(`rtmode_${k}`)) : k);
  const lab = (u: string) => bars.find((b) => b.uid === u)?.label ?? u;
  const spanUids = (s: [string, string]) => { const a = bars.findIndex((b) => b.uid === s[0]), e = bars.findIndex((b) => b.uid === s[1]); return a < 0 || e < 0 ? [] : bars.slice(Math.min(a, e), Math.max(a, e) + 1).map((b) => b.uid); };
  // RC7 3-4 · 2-1: the right-click menu of a row (lib/chartMenus), Esc lets the span go, a span is the one selection's bar range
  const pickSpan = (a: string, b: string) => { setSpan([a, b]); Lk.choose({ uid: a, span: { bars: [a, b], layers: null } }); };
  menuRef.current = {
    hasSel: () => !!span,
    clearSel: () => letGo(),
    menu: (uid, x, y) => {
      if (span) {
        const s = spanUids(span);
        if (!s.includes(uid)) { letGo(); return true; } // (a selection and a click outside it: let go)
        const a = bars.find((b) => b.uid === s[0]), z = bars.find((b) => b.uid === s[s.length - 1]);
        const ka = axis?.index.get(s[0]), kz = axis?.index.get(s[s.length - 1]);
        Lk.menu({ uid, ...barSpanMenu({ first: lab(s[0]), last: lab(s[s.length - 1]), n: s.length, open: () => open(s[0]), clear: () => letGo(),
          zoom: () => { if (ka != null && kz != null) S.getState().set({ rollZoom: [ka, kz + 1] }); },
          only: () => { setRtCond({ only: s, drop: [] }); letGo(); }, drop: () => { dropBars(s); letGo(); },
          anim: a && z && Lk.anim ? () => anim({ from: [a.uid, 1], to: [z.uid, 100000] }) : undefined,
          cause: () => { const rs = [...new Set(bars.filter((b) => s.includes(b.uid)).map((b) => d!.rolls[b.r].roll))]; setRtCond({ only: s, drop: [] }); letGo();
            Lk.nav(`/cause?eq=${encodeURIComponent(eq)}&rolls=${encodeURIComponent(rs.join(','))}`); } }, x, y, 'rolltrend') });
        return true;
      }
      Lk.menu({ uid, ...barPointMenu({ label: lab(uid), open: () => open(uid), fit: () => setVdom({}), full: () => S.getState().set({ rollZoom: null }) }, x, y, 'rolltrend') });
      return true;
    },
  };
  const misc = (key: 'rho' | 'jitter' | 'parity'): Pt[] => bars.map((b) => ({ uid: b.uid, v: onlyOut && !outliers.has(b.uid) ? null : d.rolls[b.r].series![key][b.i] ?? null, se: null, used: d.rolls[b.r].series!.used[b.i] }));
  const found = d.rolls.flatMap((ro) => ro.findings.filter((f) => f.show).map((f) => ({ ...f, roll: ro.roll })));
  return (
    <div className="roll-trend" data-testid="roll-trend" data-bars={bars.length} data-view={view} data-value={value} ref={box}>
      {Lk.hosted ? RT.diagSay : <DiagLine diag={diag} outliers={[...outliers]} testid="rt-diag" err={diagErr} onRetry={diagRetry} />}{/* (2판: the diagnosis is its own window — Q2; here the frame's waiting words only) */}
      <PositionLine eq={eq} product={product} rolls={rolls} testid="rt-position" />
      <div className="small chain-conclusion" data-testid="rt-found">  {/* (4-5 makes this the 진단 줄; here what was found, per roll) */}
        {d.rolls.map((ro) => (
          <span key={ro.roll} style={{ marginRight: 10 }} data-testid="rt-found-roll">
            <b>{ro.roll}</b>: {(ro.series?.uids.length ?? 0) > 0 && !(ro.series?.used ?? []).some(Boolean) ? wd('baro.rt.allOut', {}, ' 분석 조건 밖 — 이 롤의 bar 는 모두 뺌') : !ro.enough ? wd('baro.rt.notJudged', { why: ro.why ?? '' }, `판정 못 함 — ${ro.why ?? ''}`) : ro.findings.some((f) => f.show)
              ? caseGroups(ro.findings.filter((f) => f.show)).map(([id, fs]) => (  // (RC7 묶음 7: one chip a type — the same type twice made two equal chips)
                <span key={id} className="chip" title={wd('baro.rt.caseTip', { name: wd(`baro.lbl.case_${id}`, {}, ''), more: fs.length > 1 ? wd('baro.rt.casePlaces', { n: fs.length, where: fs.map((f) => [f.camera, f.signal, f.bars?.join(' ~ ')].filter(Boolean).join(' ') || '—').join(' · ') }, '') : '' }, `${L(`case_${id}`)}${fs.length > 1 ? ` — ${fs.length}곳: ${fs.map((f) => [f.camera, f.signal, f.bars?.join(' ~ ')].filter(Boolean).join(' ') || '—').join(' · ')}` : ''}`)}
                  data-testid={`rt-case-${id}`} data-n={fs.length} style={{ marginLeft: 4 }}>{id} {wd(`baro.lbl.case_${id}`, {}, Lko(`case_${id}`))}{fs.length > 1 ? ` ×${fs.length}` : ''}</span>))
              : ro.none ? wd('baro.rt.none', {}, ' 경향 없음') : wd('baro.rt.mixed', {}, ' 섞임 — 유형 없음')}
            {ro.enough && (ro.not_judged?.length ?? 0) > 0 && <span className="muted" data-testid="rt-not-judged" title={(ro.not_judged ?? []).map((k) => `${k} ${Lko(`case_${k}`)}`).join(' · ')}>
              {wn('baro.rt.notJudgedN', { n: ro.n_bars ?? 0, k: ro.not_judged?.length ?? 0 }, <>{' '}· bar {ro.n_bars}개 — 롤 방향 유형 {ro.not_judged?.length}개는 판정하지 않음 (bar 가 더 필요 — 없다는 뜻이 아님)</>)}</span>}
          </span>))}
      </div>
      <div className="row small chart-tools" style={{ gap: 8, flexWrap: 'wrap' }} data-testid="rt-tools">
        {!given && <><span className="seg" role="group" aria-label="줄">
          <button type="button" className={view === 'cams' ? 'on' : ''} data-testid="rt-view-cams" onClick={() => setView('cams')}>카메라별</button>
          <button type="button" className={view === 'modes' ? 'on' : ''} data-testid="rt-view-modes" onClick={() => setView('modes')}>모드별</button>
        </span>
        <span className="seg" role="group" aria-label="보는 값">
          {([['g', '성장 기울기'], ['d', '시작값'], ['both', '둘 다']] as [Value, string][]).map(([k, l]) => (
            <button key={k} type="button" className={value === k ? 'on' : ''} data-testid={`rt-value-${k}`} onClick={() => setValue(k)}>{l}</button>))}
        </span>
        <span className="seg" role="group" aria-label="이상 bar" title="이상 bar: 포함 = 그대로 분석 · 제외 = 빼고 다시 분석(모든 창) · 이상만 = 이상 bar 만 보기">
          {([['in', '이상 bar 포함'], ['out', '제외'], ['only', '이상만']] as const).map(([k, l]) => (
            <button key={k} type="button" className={cond.out === k ? 'on' : ''} data-testid={`rt-out-${k}`} onClick={() => setRtCond({ out: k })}>{l}</button>))}
        </span></>}
        {!given && <ChartTools name="rolltrend" tool={axisTool} setTool={(t) => S.getState().set({ axisTool: t })} onFullRange={() => S.getState().set({ rollZoom: null })} onValueFit={() => setVdom({})} noParity />}
        {!given && <details className="menu-details" data-testid="rt-show">
          <summary className="btn sm">표시 ▾</summary>
          <div className="menu-pop">
            {([['line', '추세선'], ['cp', '변화점'], ['err', '오차 막대']] as const).map(([k, l]) => (
              <label key={k} className="row" style={{ gap: 4 }}><input type="checkbox" data-testid={`rt-show-${k}`} checked={show[k] !== false} onChange={(e) => setShow({ ...show, [k]: e.target.checked })} />{l}</label>))}
          </div>
        </details>}
        {!given && <span className="muted" data-testid="rt-hint">휠 = 페이지 · {keyName()}+휠 = 확대 · 끌기 = bar 범위 · Shift+끌기 = 이동 · 클릭 = 선택 · 두 번 클릭 = ④</span>}
      </div>
      <div className="row small chart-sel" style={{ minHeight: 30 }} data-testid="rt-state">  {/* the state line (no balloon); its room kept */}
        {span && (<span className="row" style={{ gap: 6 }} data-testid="rt-span">{wd('baro.chain.span', {}, '선택:')} <b>{lab(span[0])} ~ {lab(span[1])}</b>
          <button type="button" className="btn sm" data-testid="rt-span-only" onClick={() => { setRtCond({ only: spanUids(span), drop: [] }); letGo(); }}>{wd('baro.lbl.menu_rt_only', {}, Lko('menu_rt_only'))}</button>
          <button type="button" className="btn sm" data-testid="rt-span-drop" onClick={() => { dropBars(spanUids(span)); letGo(); }}>{wd('baro.lbl.menu_rt_drop', {}, Lko('menu_rt_drop'))}</button>
          <button type="button" className="btn sm" data-testid="rt-span-bar" onClick={() => open(span[0])}>{wd('baro.chain.openBar', {}, 'Bar 보기에서 열기')}</button>
          {Lk.anim && <button type="button" className="btn sm" data-testid="rt-span-anim" title="고른 bar 들을 애니메이션으로 재생 (새 창 — RC6_ANIMATION 8)"
            onClick={() => { const s = spanUids(span), a = bars.find((b) => b.uid === s[0]), z = bars.find((b) => b.uid === s[s.length - 1]); if (a && z) anim({ from: [a.uid, 1], to: [z.uid, 100000] }); }}>애니메이션 보기 (이 구간)</button>}
          <button type="button" className="btn sm" data-testid="rt-span-cause" title="이 구간의 bar 만으로 원인 분석 (⑤ — 분석 조건을 넘겨줌)"
            onClick={() => { const s = spanUids(span), rs = [...new Set(bars.filter((b) => s.includes(b.uid)).map((b) => d!.rolls[b.r].roll))]; setRtCond({ only: s, drop: [] }); letGo();
              Lk.nav(`/cause?eq=${encodeURIComponent(eq)}&rolls=${encodeURIComponent(rs.join(','))}`); }}>{wd('baro.rt.spanCause', {}, '이 구간의 원인 분석')}</button>
          <button type="button" className="btn sm" aria-label={wd('baro.chain.letGoAria', {}, '선택 해제')} onClick={() => letGo()}>{wd('baro.chain.letGo', {}, '해제')}</button></span>)}
        {condText(cond, lab, outliers.size) && <span className="chip accent row" style={{ gap: 4 }} data-testid="rt-cond">{wn('baro.rt.cond', { what: condText(cond, lab, outliers.size) }, <>분석 조건: {condText(cond, lab, outliers.size)}</>)}
          <button type="button" className="btn sm" data-testid="rt-cond-reset" onClick={() => setRtCond({ out: 'in', only: null, drop: [] })}>{wd('baro.rt.condReset', {}, '모든 bar 로')}</button></span>}
      </div>
      <div className="small panel-title">
        {wd(`baro.rt.title.${value}`, {}, `${value === 'd' ? '시작값 (µm, 롤 중앙값 기준)' : value === 'g' ? '성장 기울기 (µm/100층)' : '성장 기울기 (µm/100층, 진한 점) · 시작값 (µm, 옅은 점)'} — bar 순서, 점 = bar 하나, 막대 = ±2 오차`)}</div>
      <BarAxisHead axis={axis} selUid={selUid} testid="rt-head" />
      <VDom.Provider value={vdomCtx}>
      <div className="rt-rows" data-testid="rt-rows">
        {names.map((k) => {
          const g = value !== 'd' ? { p: pts(k, 'g'), ...lines(k, 'g') } : null, s = value !== 'g' ? { p: pts(k, 'd'), ...lines(k, 'd') } : null;
          return <Row key={`${view}-${k}`} testid={`rt-row-${k.replace(' ', '')}`} label={name(k)} glyph={view === 'modes' && GLYPH_KEYS.mode.includes(k) ? k : undefined} axis={axis} sel={selUid ?? null} show={show} onPick={onBar} onSpan={pickSpan} span={span} focus={focus?.bars}
            main={g ?? s!} second={g && s ? s : null} unit={value === 'd' ? 'µm' : unitW('µm/100층')} color={value === 'd' ? LAYER.barStart : LAYER.now}
            refQ={(view === 'modes' ? refBands?.rows[k] : refBands?.cams[k])?.[value === 'd' ? 'd' : 'g']} refTip={refTip} acts={acts} />;
        })}
        <Row testid="rt-row-rho" label={wd('baro.rt.row.rho', {}, '되돌아감')} axis={axis} sel={selUid ?? null} show={{}} onPick={onBar} onSpan={pickSpan} span={span} focus={focus?.bars}
          refQ={refBands?.misc.rho} refTip={refTip} acts={acts} main={{ p: misc('rho'), ln: [], cp: [] }} unit={`${wd(`baro.lbl.rtmode_${d.rolls[0]?.series?.main ?? 'Tx'}`, {}, Lko(`rtmode_${d.rolls[0]?.series?.main ?? 'Tx'}`))} · %`} color="#5B6470" bars kind="rho"
          empty={wd('baro.rt.rhoEmpty', {}, '계산 못 함 — bar 안에서 자란 양이 작음 (앞 bar 가 자라야 다음 bar 가 돌아갔는지 셈)')} />
        <Row testid="rt-row-jitter" label={wd('baro.rt.row.jitter', {}, '흔들림')} axis={axis} sel={selUid ?? null} show={{}} onPick={onBar} onSpan={pickSpan} span={span} focus={focus?.bars}
          refQ={refBands?.misc.jitter} refTip={refTip} acts={acts} main={{ p: misc('jitter'), ln: [], cp: [] }} unit="µm" color="#5B6470" />
        <Row testid="rt-row-parity" label={wd('baro.rt.row.parity', {}, '홀짝 차 변화')} axis={axis} sel={selUid ?? null} show={{}} onPick={onBar} onSpan={pickSpan} span={span} focus={focus?.bars}
          refQ={refBands?.misc.parity} refTip={refTip} acts={acts} main={{ p: misc('parity'), ln: [], cp: [] }} unit="µm" color="#5B6470" />
        <Band d={d.rolls} bars={bars} axis={axis} sel={selUid ?? null} onPick={onBar} />
      </div>
      </VDom.Provider>
      {found.length === 0 && d.rolls.some((r) => r.findings.some((f) => !f.show)) && <div className="small muted" data-testid="rt-none">
        {wn('baro.rt.hidden', { ids: [...new Set(d.rolls.flatMap((r) => r.findings.filter((f) => !f.show).map((f) => f.id)))].join(' · ') }, <>찾았지만 보이지 않는 유형: {[...new Set(d.rolls.flatMap((r) => r.findings.filter((f) => !f.show).map((f) => f.id)))].join(' · ')} — 합성 검증 95 % 에 못 미쳐 이름은 붙이지 않음 (이상 bar 줄은 그대로)</>)}</div>}
    </div>
  );
}

/** 7-나 R7: a record's mark in a row — the bars (uids, in axis order) of the rolls before and after it. */
type ActMark = { id: string; before: string[]; after: string[]; tip: string };
/** The middle value of the row's points on these bars (used ones · finite) — none: null. */
function med(p: Pt[], uids: string[]): number | null {
  const want = new Set(uids), v = p.filter((q) => want.has(q.uid) && q.used && q.v != null && Number.isFinite(q.v)).map((q) => q.v as number).sort((a, b) => a - b);
  if (!v.length) return null;
  const h = (v.length - 1) / 2; return (v[Math.floor(h)] + v[Math.ceil(h)]) / 2;
}

function Row({ label, axis, main, second, unit, color, sel, show, onPick, onSpan, testid, bars: asBars = false, kind, span, empty, focus, glyph, refQ, refTip, acts }: {
  /** 7-나 R7: the records' marks — a line at the first bar after · the middle value of the bars before (grey) · after (blue) */ acts?: ActMark[];
  /** 7-나 R3: the reference band of this row's main value */ refQ?: RefQ | null; refTip?: string;
  /** U-191 · 그림 문자 §4 뒤: a mode row's B glyph (24 px under its name — rows 56 px or taller) */ glyph?: string;
  label: string; axis: BarAxis; main: { p: Pt[]; ln: Ln[]; cp: Cp[] }; second?: { p: Pt[]; ln: Ln[]; cp: Cp[] } | null; unit: string; color: string;
  sel: string | null; show: Record<string, boolean>; onPick?: (uid: string) => void; onSpan: (a: string, b: string) => void; testid: string; bars?: boolean; kind?: string;
  span?: [string, string] | null; empty?: string; focus?: string[];
}) {
  const ROW_H = useRowHeight(); // (RC8 U-10: the FP run chart's row height)
  const nav = useAppNav(), Lk = useWinLink(), wd = useWinWords();
  const open = (u: string) => (Lk.look ? Lk.look(u) : nav(barHref(u)));
  const svgEl = useRef<SVGSVGElement | null>(null);
  const vd = useContext(VDom), manual = vd.dom[testid] ?? null, WS = useWinStore();
  const domRef = useRef<{ lo: number; hi: number }>({ lo: 0, hi: 1 }); // (this row's value axis as drawn — Shift + wheel zooms it about the mouse)
  const { ref: navRef } = useAxisNav(axis, 'rolltrend', () => (svgEl.current?.getBoundingClientRect().left ?? 0) + AXIS_L,
    { onPick: (u) => onPick?.(u), onOpen: open, onSpan, span: () => vd.span?.() ?? null },
    { onContext: (u, x, y) => { const b = axis.bars[Math.max(0, Math.min(axis.bars.length - 1, Math.floor(u)))]; return b ? vd.menu?.(b.uid, x, y) ?? false : false; },
      hasSelection: () => vd.hasSel?.() ?? false, onClear: () => vd.clearSel?.(),
      ...(kind === 'rho' ? {} : {
      valueZone: (_t, cx) => { const r = svgEl.current?.getBoundingClientRect(); return !!r && cx - r.left < AXIS_L; }, // (차트 조작 대조표 '롤 경향' 일부 → 됨: the value axis' zone — Shift + wheel / the wheel there zooms the value)
      onHomeAll: () => { WS.getState().set({ rollZoom: null }); vd.clear?.(); }, // (Home: both axes back — every row's value zoom too)
      valueAt: (_x, y) => { const r = svgEl.current?.getBoundingClientRect(), { lo, hi } = domRef.current; return r ? lo + ((H - 5 - (y - r.top)) / (H - 10)) * (hi - lo) : (lo + hi) / 2; },
      onValueZoom: (f, at) => { const { lo, hi } = domRef.current, c = at ?? (lo + hi) / 2; vd.set(testid, [c - (c - lo) * f, c + (hi - c) * f]); },
    }) });
  const setSvg = useCallback((el: SVGSVGElement | null) => { svgEl.current = el; navRef(el as unknown as HTMLElement | null); }, [navRef]);
  const W = AXIS_L + axis.plotW + AXIS_R, H = ROW_H;
  const cx = (u: string) => { const s = axis.slot(u); return s ? AXIS_L + (s[0] + s[1]) / 2 : -1e6; };
  const x0 = (u: string) => AXIS_L + (axis.slot(u)?.[0] ?? -1e6), x1 = (u: string) => AXIS_L + (axis.slot(u)?.[1] ?? -1e6);
  const vis = (u: string) => cx(u) >= AXIS_L - 0.5 && cx(u) <= W - AXIS_R + 0.5;
  const scale = (p: Pt[], own = false) => {
    if (kind === 'rho') return { lo: 0, hi: 1, y: (y: number) => H - 5 - Math.max(0, Math.min(1, y)) * (H - 10) };
    const mk = (lo: number, hi: number) => ({ lo, hi, y: (y: number) => H - 5 - ((Math.max(lo, Math.min(hi, y)) - lo) / (hi - lo)) * (H - 10) });
    if (own && manual) return mk(manual[0], manual[1]);
    // RC7 3-3 값 맞춤: the bars shown (the zoom) fill 80 % of the row, as the run chart; a bar beyond sits on the edge, hollow
    const v = p.flatMap((q) => (q.v == null || !q.used || !vis(q.uid) ? [] : show.err !== false && q.se != null ? [q.v - 2 * q.se, q.v + 2 * q.se] : [q.v]));
    if (!v.length) return mk(-1, 1);
    const lo0 = Math.min(...v), hi0 = Math.max(...v), f = fitDomain(lo0, hi0, { fill: 0.8, minSpan: Math.max(1e-6, Math.abs(hi0) * 0.02, Math.abs(lo0) * 0.02) });
    return f ? mk(f[0], f[1]) : mk(-1, 1);
  };
  const A = scale(main.p, true), B = second ? scale(second.p) : null;
  domRef.current = { lo: A.lo, hi: A.hi };
  const far = (S: typeof A, v: number) => v < S.lo || v > S.hi;
  const draw = (set: { p: Pt[]; ln: Ln[]; cp: Cp[] }, S: typeof A, c: string, faint: boolean) => (<g data-set={faint ? 'second' : 'main'}>
    {show.line !== false && set.ln.map((l, j) => <line key={`l${j}`} x1={cx(l.a)} x2={cx(l.b)} y1={S.y(l.y0)} y2={S.y(l.y1)} stroke={c} strokeWidth={1} opacity={0.6} data-testid="rt-trend" />)}
    {show.cp !== false && set.cp.map((p, j) => (<g key={`c${j}`} data-testid="rt-cp">
      <line x1={x0(p.at)} x2={x0(p.at)} y1={2} y2={H - 2} stroke="#1C1F24" strokeDasharray="3 2" />
      <line x1={x0(p.from)} x2={x0(p.at)} y1={S.y(p.before)} y2={S.y(p.before)} stroke={c} strokeDasharray="2 2" opacity={0.7} />
      <line x1={x0(p.at)} x2={x1(p.to)} y1={S.y(p.after)} y2={S.y(p.after)} stroke={c} strokeDasharray="2 2" opacity={0.7} /></g>))}
    {set.p.map((q) => (q.v == null || !vis(q.uid) ? null : asBars ? (
      <rect key={q.uid} x={cx(q.uid) - 2} width={4} y={S.y(q.v)} height={Math.max(0.5, S.y(0) - S.y(q.v))} fill={q.used ? c : NONE_COLOR} data-testid="rt-pt" data-uid={q.uid}>
        <title>{wd('baro.rt.rhoTip', { pct: Math.round(q.v * 100) }, `${Math.round(q.v * 100)} % — 앞 bar 에서 자란 만큼 다음 bar 가 처음으로 돌아갔나`)}</title></rect>
    ) : (<g key={q.uid}>
      {show.err !== false && q.se != null && <line x1={cx(q.uid)} x2={cx(q.uid)} y1={S.y(q.v - 2 * q.se)} y2={S.y(q.v + 2 * q.se)} stroke={q.used ? c : NONE_COLOR} opacity={faint ? 0.35 : 0.6} />}
      <circle cx={cx(q.uid)} cy={S.y(q.v)} r={q.uid === sel ? 4 : 2.5} fill={!q.used || far(S, q.v) ? '#fff' : q.uid === sel ? '#1F5FBF' : c} stroke={!q.used ? NONE_COLOR : far(S, q.v) ? c : undefined}
        opacity={faint ? 0.45 : 1} data-testid={faint ? 'rt-pt2' : 'rt-pt'} data-uid={q.uid} data-out={q.used ? undefined : 1} data-beyond={far(S, q.v) ? 1 : undefined}>
        <title>{`${fmt(q.v, 2)} ${faint ? 'µm' : unit}${q.se != null ? ` ± ${fmt(2 * q.se, 2)}` : ''}${far(S, q.v) ? wd('baro.rt.beyond', {}, ' (축 밖 — 가장자리에 표시)') : ''}${q.used ? '' : wd('baro.rt.leftOut', {}, ' — 분석에서 뺀 bar')}`}</title></circle></g>)))}
  </g>);
  return (
    <svg ref={setSvg} width={W} height={H} className="datum-spark" data-testid={testid} data-cps={main.cp.length} role="img" aria-label={label}
      style={{ display: 'block', borderTop: '1px solid var(--border)', touchAction: 'none' }}
      onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(), b = axis.bars[Math.floor(axis.u(e.clientX - r.left - AXIS_L))]; Lk.setPointer(b && e.clientX - r.left >= AXIS_L ? b.uid : null); }}
      onMouseLeave={() => Lk.setPointer(null)}>
      <text x={2} y={12} fontSize={10} fill="#1C1F24" fontWeight={700}>{label}</text>
      <text x={2} y={24} fontSize={9} fill="#8A93A0">{unit}</text>
      {glyph && H >= 56 && <g transform="translate(2 30)" data-testid="rt-glyph" data-k={glyph}><GlyphPlain set="mode" k={glyph} size={24} /></g>}
      <g fontSize={8} fill="#8A93A0" textAnchor="end" data-testid="rt-axis">
        <text x={AXIS_L - 4} y={A.y(A.hi) + 3}>{kind === 'rho' ? '100 %' : fmt(A.hi, Math.abs(A.hi) < 10 ? 2 : 1)}</text>
        <text x={AXIS_L - 4} y={A.y(A.lo) + 3}>{kind === 'rho' ? '0' : fmt(A.lo, Math.abs(A.lo) < 10 ? 2 : 1)}</text>
        {B && <text x={W - 2} y={10} fontSize={8}>{wd('baro.rt.startRange', { lo: fmt(B.lo, 1), hi: fmt(B.hi, 1) }, `시작값 ${fmt(B.lo, 1)} ~ ${fmt(B.hi, 1)} µm`)}</text>}
      </g>
      {span && axis.slot(span[0]) && axis.slot(span[1]) && <rect x={x0(span[0])} width={Math.max(1, x1(span[1]) - x0(span[0]))} y={0} height={H} fill="#1F5FBF" opacity={0.08} data-testid="rt-span-shade" />}
      {(focus ?? []).map((u) => axis.slot(u) && <rect key={`f${u}`} x={x0(u)} width={Math.max(1, x1(u) - x0(u))} y={0} height={H} fill="#DD6B20" opacity={0.12} data-testid="rt-focus" />)}
      <RefBand q={refQ} y={A.y} x0={AXIS_L} x1={W - AXIS_R} tip={refTip ?? ''} testid="rt-ref-band" />
      {(acts ?? []).map((m) => { const mb = med(main.p, m.before), ma = med(main.p, m.after), xa = x0(m.after[0]);
        return (<g key={m.id} data-testid="rt-act" data-id={m.id} data-before={mb ?? ''} data-after={ma ?? ''}>
          <title>{m.tip}</title>
          <line x1={xa} x2={xa} y1={0} y2={H} stroke="#1F5FBF" strokeWidth={1.5} strokeDasharray="5 2" />
          {mb != null && <line data-testid="rt-act-before" x1={x0(m.before[0])} x2={xa} y1={A.y(mb)} y2={A.y(mb)} stroke="#8A93A0" strokeWidth={3} opacity={0.8} />}
          {ma != null && <line data-testid="rt-act-after" x1={xa} x2={x1(m.after[m.after.length - 1])} y1={A.y(ma)} y2={A.y(ma)} stroke="#1F5FBF" strokeWidth={3} opacity={0.8} />}
        </g>); })}
      <line x1={AXIS_L} x2={W - AXIS_R} y1={A.y(0)} y2={A.y(0)} stroke="var(--border)" />
      {empty && main.p.every((q) => q.v == null) && <text x={AXIS_L + 8} y={H / 2 + 3} fontSize={10} fill="#8A93A0" data-testid="rt-empty">{empty}</text>}
      <Hover axis={axis} H={H} />
      {B && second && draw(second, B, LAYER.barStart, true)}
      {draw(main, A, color, false)}
    </svg>
  );
}

/** The type band and the outlier row: per bar what it does (grows — the largest mode; one bar — the kinds; nothing). */
function Band({ d, bars, axis, sel, onPick }: { d: RollTrendRoll[]; bars: { uid: string; label: string; r: number; i: number }[]; axis: BarAxis; sel: string | null; onPick?: (u: string) => void }) {
  const W = AXIS_L + axis.plotW + AXIS_R;
  const nav = useAppNav(), Lk = useWinLink(), wd = useWinWords();
  const box = (u: string) => axis.slot(u);
  return (
    <><svg width={W} height={34} data-testid="rt-band" role="img" aria-label={wd('baro.rt.bandAria', {}, '유형 띠 · 이상 bar')} style={{ display: 'block', borderTop: '1px solid var(--border)' }}>
      <defs><pattern id="rt-dots" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="0.9" fill="#fff" /></pattern></defs>
      <text x={2} y={12} fontSize={10} fill="#1C1F24" fontWeight={700}>{wd('baro.rt.band', {}, '유형 띠')}</text>
      <text x={2} y={29} fontSize={10} fill="#1C1F24" fontWeight={700}>{wd('baro.rt.out', {}, '이상 bar')}</text>
      {bars.map((b) => {
        const s = box(b.uid), c = d[b.r].series!.cell[b.i];
        if (!s || AXIS_L + s[1] < AXIS_L) return null;
        const x = AXIS_L + s[0] + 0.5, w = Math.max(1, s[1] - s[0] - 1);
        const fill = c.kind === 'grow' ? levelColor(c.level) : c.kind === 'bar' ? WARNING_RED : '#ECEEF1';
        const tip = c.kind === 'grow' ? wd('baro.fprun.rt.grow', { bar: b.label, mode: wd(`baro.lbl.rtmode_${c.mode}`, {}, ''), e: fmt(c.E, 2), margin: c.pct == null || !c.level ? wd('baro.fprun.rt.marginNone', {}, '') : wd('baro.fprun.rt.margin', { pct: c.pct.toFixed(1), level: wd(`baro.fprun.level.${c.level}`, {}, '') }, '') }, `${b.label} · 자람 — ${Lko(`rtmode_${c.mode}`)} ${fmt(c.E, 2)} µm${marginWords(c.pct, c.level)}`)
          : c.kind === 'bar' ? wd('baro.fprun.rt.bar', { bar: b.label, what: c.what.map((k) => wd(`baro.fprun.out.${k}`, {}, OUT_NAME[k] ?? k)).join(' · ') }, `${b.label} · 이상 bar — ${c.what.map((k) => OUT_NAME[k] ?? k).join(' · ')}`) : wd('baro.fprun.rt.none', { bar: b.label }, `${b.label} · 경향 없음`);
        return (<g key={b.uid} style={{ cursor: 'pointer' }} onClick={() => onPick?.(b.uid)} onDoubleClick={() => (Lk.look ? Lk.look(b.uid) : nav(barHref(b.uid)))} data-testid="rt-cell" data-uid={b.uid} data-kind={c.kind} data-level={c.kind === 'grow' ? c.level ?? 'um' : ''}>
          <rect x={x} y={3} width={w} height={11} fill={fill} opacity={c.kind === 'grow' ? 0.75 : 1} stroke={b.uid === sel ? '#1F5FBF' : undefined} strokeWidth={b.uid === sel ? 2 : 0} />
          {c.kind === 'bar' && <rect x={x} y={3} width={w} height={11} fill="url(#rt-dots)" />}
          {c.kind === 'bar' && <text x={x + w / 2} y={30} fontSize={9} textAnchor="middle" fill={WARNING_RED} data-testid="rt-out">{c.what.map((k) => OUT_MARK[k] ?? '·').join('')}</text>}
          <title>{tip}</title></g>);
      })}
    </svg><EffectLegend style={{ paddingLeft: AXIS_L, marginTop: 2 }} bounds={d.find((r) => r.series?.bounds)?.series?.bounds} /></>
  );
}

/** The pointer's bar (MULTIWINDOW 4.1 표시 겹): only this line re-renders when the pointer moves. */
function Hover({ axis, H }: { axis: BarAxis; H: number }) {
  const hover = useLinkPointer(useWinLink(), (p) => p.uid);
  const s = hover ? axis.slot(hover) : null;
  return s ? <line x1={AXIS_L + (s[0] + s[1]) / 2} x2={AXIS_L + (s[0] + s[1]) / 2} y1={0} y2={H} stroke="#1C1F24" strokeWidth={1} data-testid="rt-hover" /> : null;
}

/** The findings of one roll by type (in their order) — a type found at two places is one chip with its count. */
function caseGroups<T extends { id: string }>(fs: T[]): [string, T[]][] {
  const m = new Map<string, T[]>();
  fs.forEach((f) => m.set(f.id, [...(m.get(f.id) ?? []), f]));
  return [...m.entries()];
}
