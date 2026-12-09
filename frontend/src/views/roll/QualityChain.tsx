// ③ 품질 사슬 (PLAN H9): one roll's bars in the matrix order (bar 1 on the left, as the matrix) in three rows that
// line up — the final grade, the margin each cause group used at the bar's cause layer (stacked, %p; the dashed
// lines are where a bar falls to B (100 − A limit) and to C (100 − B limit)), and a shape index (default: the roll's
// main factor's index) — with the rule-based conclusion. A bar opens ④. RC5 4: the bars on the common bar axis of the
// analysis tabs (the panel's full width, a bar at the same x as on the FP run chart). The numbers: GET …/quality-chain
// (the bar table = the ④ cause panel).
import { ChartTools } from '../../components/ChartTools';
import { useSessionState } from '../../lib/viewState';
import { api, type QualityChain as Chain } from '../../api';
import { useAsync } from '../../hooks';
import { barHref, fmt, rollLabel } from '../../lib/format';
import { gradeColor } from '../../lib/grade';
import { L } from '../../lib/labels';
import { useAppNav } from '../../lib/nav';
import { CAUSE_COLORS } from '../../lib/palette';
import { FragmentLine } from '../../components/FragmentLine';
import { LoadState } from '../../components/LoadState';
import { BarAxisHead } from '../../components/BarAxisHead';
import { AXIS_L, AXIS_R, type BarAxis } from '../../lib/barAxis';
import { useAxisNav, useRollAxis } from '../../lib/useRollAxis';
import { keyName } from '../../lib/interaction';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLinkPointer, useLinkSpanFollow, useWinLink } from '../../lib/winLink';
import { useWinStore, useWinWords, useWinWordsNode } from '../../lib/winStore';
import { barPointMenu, barSpanMenu } from '../../lib/chartMenus';
import { PositionLine } from '../../components/PositionLine';
import { useRowHeight } from '../../lib/rowHeight';

const GROUPS = ['group_trend', 'group_jitter', 'group_datum'];
// fix 22: the names from the one dictionary (ko (en))
// (a function: the dictionary comes with GET /settings, after this module loads)
const METRICS = (): [string, string][] => [['', `${L('main_factor')} 의 지수 (자동)`], ['Tilt', L('tilt')], ['Bow', L('bow')], ['Zigzag', L('zigzag')], ['Scale', L('scale_profile')],
  ['Twist', L('twist')], ['Envelope', L('envelope_index')], ['Overlap', L('overlap_loss')], ['BSI', L('bsi')]];
const LABEL_W = AXIS_L, GRADE_H = 16, PAD = 6; // (RC8 U-10: the value rows at the FP run chart's row height — useRowHeight)

/** 5단계 차례 5 걸음 4: what a 2판 window gives — the conclusion's roll (the group's current bar's roll — Q1), the index (the
 *  window's option) and the answer (the frame's store, roll by roll): no select of its own, no question of its own. */
export type ChainGiven = { cur: string | null; metric: string; ch: (Chain & { focus?: string[] }) | null; err: string | null; retry: () => void };

export function QualityChainTab({ eq, product, rolls, selUid = null, onBar, given }: { eq: string; product: string; rolls: string[]; selUid?: string | null; onBar?: (uid: string) => void; given?: ChainGiven }) {
  const [roll, setRoll] = useSessionState<string | null>('roll', 'chain.roll', null); // S2: kept in this browser tab
  const [metric0, setMetric] = useSessionState('roll', 'chain.metric', '');
  const cur = given ? given.cur : roll && rolls.includes(roll) ? roll : rolls[0] ?? null;
  const metric = given ? given.metric : metric0;
  const S = useWinStore(); // (5단계 차례 5: a 2판 window's store — the old frame: the app store)
  const w = useWinWords(); // (걸음 13: the terms' words in a 2판 window — rc8's in the old frame)
  // RC8 B16: every chosen roll on the one axis (as the FP run · roll trend · Datum trend) — the chosen roll gives the
  // conclusion and the third row's index, the others are drawn with the same index beside it
  const [ch0, err0, , retry0] = useAsync(async () => {
    if (!cur || given) return null;
    const main = await api.qualityChain(eq, cur, product, metric || null);
    const others = await Promise.all(rolls.filter((r) => r !== cur).map((r) => api.qualityChain(eq, r, product, main.metric).catch(() => null)));
    return { ...main, bars: [...main.bars, ...others.flatMap((o) => o?.bars ?? [])], focus: main.bars.map((b) => b.uid) };
  }, [eq, product, cur, metric, rolls.join(','), !!given]);
  const ch = given ? given.ch : ch0, err = given ? given.err : err0, retry = given ? given.retry : retry0;
  const { axis, box } = useRollAxis(eq, product, rolls);
  const axisTool = S((st) => st.axisTool);
  if (!cur) return <div className="empty small">표시 중 롤이 없습니다</div>;
  return (
    <div data-testid="quality-chain" ref={box}>
      <PositionLine eq={eq} product={product} rolls={rolls} testid="chain-position" />
      <div className="row small" style={{ gap: 8, flexWrap: 'wrap' }}>
        {!given && <><label htmlFor="qc-roll" className="muted" title="결론과 셋째 줄의 지수를 정하는 롤 — 고른 롤은 모두 같은 축에 그림">결론의 롤</label>
        <select id="qc-roll" className="select sm" value={cur} onChange={(e) => setRoll(e.target.value)}>
          {rolls.map((r) => <option key={r} value={r}>{rollLabel(r, rolls)}</option>)}
        </select>
        <label htmlFor="qc-metric" className="muted">셋째 줄 지수</label>
        <select id="qc-metric" className="select sm" value={metric} onChange={(e) => setMetric(e.target.value)}>
          {METRICS().map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select></>}
        {GROUPS.map((g) => <span key={g} className="row" style={{ gap: 3 }}><i className="sw" style={{ background: CAUSE_COLORS[g] }} />{w(`baro.lbl.${g}`, {}, L(g))}</span>)}
      </div>
      {!given && <ChartTools name="chain" tool={axisTool} setTool={(t) => S.getState().set({ axisTool: t })} onFullRange={() => S.getState().set({ rollZoom: null })} onValueFit={() => S.getState().set({ chainCmax: null })} noParity />}
      {!ch || !axis ? <LoadState err={err} onRetry={retry} compact /> : <ChainSvg ch={ch} axis={axis} selUid={selUid} onBar={onBar} />}
    </div>
  );
}

function ChainSvg({ ch, axis, selUid, onBar }: { ch: Chain & { focus?: string[] }; axis: BarAxis; selUid: string | null; onBar?: (uid: string) => void }) {
  const CONS_H = useRowHeight(), IDX_H = CONS_H; // (RC8 U-10: the margin used and the index rows at the FP run chart's row height)
  const nav = useAppNav();
  const Lk = useWinLink(), S = useWinStore(); // (5단계 차례 5: the channels · the store through the adapters — the old frame: the old modules · the app store)
  const wd = useWinWords(), wn = useWinWordsNode();
  const unitW = (u: string) => { const m = /^µm\/(\d+)층$/.exec(u); return m ? wd('baro.mg.unitPer', { n: m[1] }, u) : u; };
  // (a bar opened: ④ in the old frame; a 2판 window — its double click: the detail pane looks at it (U-43), a menu row: the bridge)
  const open = (u: string) => (Lk.look ? Lk.look(u) : nav(barHref(u)));
  const svgEl = useRef<SVGSVGElement | null>(null);
  // (5단계 차례 5 걸음 7: a 2판 window's 전체 범위 · 값 맞춤 — the frame's commands; the old frame: ChartTools' buttons)
  useEffect(() => { Lk.handle({ 'chain.full': () => { S.getState().set({ rollZoom: null }); }, 'chain.valueFit': () => { S.getState().set({ chainCmax: null }); } }); }, [Lk, S]);
  // RC5 2.5: click = the bar chosen (the matrix outline, ④ follows), double click = ④, the zoom key + wheel = the shared zoom
  const setSvg = useCallback((el: SVGSVGElement | null) => { svgEl.current = el; navRefC.current?.(el as unknown as HTMLElement | null); }, []);
  const navRefC = useRef<((el: HTMLElement | null) => void) | null>(null);
  // RC7 3-2 · 3-4: drag = a bar range (the one selection), right click = the menu (lib/chartMenus), Esc = let it go
  const [span, setSpan] = useState<[string, string] | null>(null);
  const letGo = useLinkSpanFollow(Lk, span, setSpan); // (RC8 묶음 B · U-7: the one selection's span — let go everywhere)
  const cManual = S((st) => st.chainCmax), cmaxRef = useRef(5);
  // (on the common axis: every roll shown — RC8 B16)
  const spanUids = (sp: [string, string]) => { const a = axis.index.get(sp[0]), e = axis.index.get(sp[1]); return a == null || e == null ? [] : axis.bars.slice(Math.min(a, e), Math.max(a, e) + 1).map((b) => b.uid); };
  const lab = (u: string) => axis.bars.find((b) => b.uid === u)?.label ?? u.split('|')[3] ?? u;
  const zoomTo = (sp: string[]) => { const ka = axis.index.get(sp[0]), kz = axis.index.get(sp[sp.length - 1]); if (ka != null && kz != null) S.getState().set({ rollZoom: [ka, kz + 1] }); };
  const onContext = (u: number, x: number, y: number) => {
    const uid = axis.bars[Math.max(0, Math.min(axis.bars.length - 1, Math.floor(u)))]?.uid;
    if (!uid) return false;
    if (span) {
      const sp = spanUids(span);
      if (!sp.includes(uid)) { letGo(); return true; }
      Lk.menu({ ...barSpanMenu({ first: lab(sp[0]), last: lab(sp[sp.length - 1]), n: sp.length, open: () => open(sp[0]), zoom: () => zoomTo(sp), clear: () => letGo() }, x, y, 'chain'), uid });
      return true;
    }
    Lk.menu({ ...barPointMenu({ label: lab(uid), open: () => open(uid), fit: () => S.getState().set({ chainCmax: null }), full: () => S.getState().set({ rollZoom: null }) }, x, y, 'chain'), uid });
    return true;
  };
  const { ref: navRef } = useAxisNav(axis, 'chain', () => (svgEl.current?.getBoundingClientRect().left ?? 0) + LABEL_W,
    { onPick: onBar, onOpen: open, onSpan: (a, b) => { setSpan([a, b]); Lk.choose({ uid: a, span: { bars: [a, b], layers: null } }); }, span },
    { onContext, hasSelection: () => !!span, onClear: () => letGo(),
      onValueZoom: (f) => S.getState().set({ chainCmax: Math.max(1, cmaxRef.current * f) }), // (from 0: the zoom keeps 0 at the bottom)
      valueZone: (_t, cx) => { const r = svgEl.current?.getBoundingClientRect(); return !!r && cx - r.left < LABEL_W; }, // (차트 조작 대조표 '품질 사슬' 일부 → 됨: the value axis' zone)
      onHomeAll: () => S.getState().set({ rollZoom: null, chainCmax: null }) }); // (Home: both axes back)
  navRefC.current = navRef;
  const n = ch.bars.length;
  const W = LABEL_W + axis.plotW + AXIS_R; // RC5 4 (#12): the panel's full width, the common axis
  const slot = (uid: string) => { const s = axis.slot(uid); return s && s[1] > 0 && s[0] < axis.plotW ? [LABEL_W + Math.max(0, s[0]), LABEL_W + Math.min(axis.plotW, s[1])] : null; }
  const used = ch.bars.map((b) => GROUPS.reduce((s, g) => s + Math.max(0, b.groups[g] ?? 0), 0));
  const lines = ch.bars.flatMap((b) => [b.limit_a, b.limit_b].filter((v): v is number => v != null).map((v) => 100 - v));
  // RC7 3-3: the consumption band (%p, from 0) fits the bars shown (80 %) — Shift + wheel sets it by hand, [값 맞춤] back
  const shownUsed = used.filter((_, i) => slot(ch.bars[i].uid) != null);
  const cmax = cManual ?? Math.max(5, ...(shownUsed.length ? shownUsed : used), ...lines) / 0.8;
  cmaxRef.current = cmax;
  const vals = ch.bars.map((b) => b.value).filter((v): v is number => v != null);
  const vmax = Math.max(1e-9, ...vals.map(Math.abs));
  const y1 = PAD, y2 = y1 + GRADE_H + PAD, y3 = y2 + CONS_H + PAD, H = y3 + IDX_H + 18;
  const cy = (p: number) => y2 + CONS_H - (p / cmax) * CONS_H;
  const lim = (k: 'limit_a' | 'limit_b') => ch.bars.find((b) => b[k] != null)?.[k] ?? null;
  const la = lim('limit_a'), lb = lim('limit_b');
  return (
    <>
      {ch.conclusion_fragments ? <FragmentLine frags={ch.conclusion_fragments} testid="chain-conclusion" onLink={(l) => {  // G9 · fix 20: the rule table
        const b = l.bar_pos != null ? ch.bars.find((x) => x.pos === l.bar_pos) : null;
        if (b) open(b.uid);
      }} /> : <div className="cause-line" data-testid="chain-conclusion">{ch.conclusion}</div>}
      <BarAxisHead axis={axis} testid="chain-head" />
      <svg ref={setSvg} width={W} height={H} role="img" aria-label={wd('baro.chain.aria', {}, '품질 사슬 — 등급, 갈래별 마진 소모, 형상 지수')} data-testid="chain-svg" data-n={n} style={{ display: 'block', touchAction: 'none' }}
        onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(), x = e.clientX - r.left - LABEL_W, b = x >= 0 ? axis.bars[Math.floor(axis.u(x))] : undefined; Lk.setPointer(b?.uid ?? null); }} /* (from the shared axis, as the Datum trend: one bar under the mouse, never cleared by a neighbour's leave) */
        onMouseLeave={() => Lk.setPointer(null)}
        data-bar-x={JSON.stringify(ch.bars.map((b) => [b.uid, slot(b.uid)?.[0] ?? null]).filter((x) => x[1] != null).map(([u, x]) => [u, Math.round((x as number) * 10) / 10]))}>
        <text x={0} y={y1 + 12} fontSize={10}>{wd('baro.chain.grade', {}, '최종 등급')}</text>
        <text x={0} y={y2 + 12} fontSize={10}>{wd('baro.chain.used', {}, '마진 소모 (%p)')}</text>
        <text x={0} y={y2 + 24} fontSize={9} fill="var(--muted)">{wd('baro.chain.causeLayer', {}, '원인 층 기준')}</text>
        <text x={0} y={y3 + 12} fontSize={10} data-testid="chain-metric-label">{wd('baro.chain.metric', { m: ch.metric_label }, ch.metric_label)}</text>
        <text x={0} y={y3 + 24} fontSize={9} fill="var(--muted)">{unitW(ch.unit)}</text>
        {la != null && <><line x1={LABEL_W} x2={W} y1={cy(100 - la)} y2={cy(100 - la)} stroke={gradeColor('B')} strokeDasharray="4 3" data-testid="chain-line-b" />
          <text x={LABEL_W - 4} y={cy(100 - la) + 3} fontSize={9} textAnchor="end" fill="var(--muted)">→B</text></>}
        {lb != null && <><line x1={LABEL_W} x2={W} y1={cy(100 - lb)} y2={cy(100 - lb)} stroke={gradeColor('C')} strokeDasharray="4 3" data-testid="chain-line-c" />
          <text x={LABEL_W - 4} y={cy(100 - lb) + 3} fontSize={9} textAnchor="end" fill="var(--muted)">→C</text></>}
        {ch.bars.map((b, i) => {
          const sl = slot(b.uid);
          if (!sl) return null;
          const x0 = sl[0] + 1, w = Math.max(1, sl[1] - sl[0] - 2), cw = sl[1] - sl[0];
          let acc = 0;
          return (
            <g key={b.uid} data-testid="chain-bar" data-pos={b.pos} data-uid={b.uid} data-grade={b.final_grade ?? ''} style={{ cursor: 'pointer' }}
              opacity={ch.focus && !ch.focus.includes(b.uid) ? 0.55 : 1} data-focus={ch.focus ? String(ch.focus.includes(b.uid)) : ''}
>
              <title>{wd('baro.chain.barTip', { bar: b.label, g: b.final_grade ?? wd('baro.chain.none', {}, '없음'), m: fmt(b.final_margin, 1), groups: GROUPS.map((g) => `${wd(`baro.lbl.${g}`, {}, L(g))} ${fmt(b.groups[g] ?? null, 1)} %p`).join('\n'), main: b.main_factor ? wd('baro.chain.main', { f: wd(`baro.lbl.${b.main_factor}`, {}, L(b.main_factor)) }, '') : '', metric: ch.metric_label, v: fmt(b.value, 2), u: unitW(ch.unit) },
                `${b.label} · 최종 등급 ${b.final_grade ?? '없음'} · 최종 MARGIN ${fmt(b.final_margin, 1)} %\n${GROUPS.map((g) => `${L(g)} ${fmt(b.groups[g] ?? null, 1)} %p`).join('\n')}${b.main_factor ? `\n주 요인 ${L(b.main_factor)}` : ''}\n${ch.metric_label} ${fmt(b.value, 2)} ${ch.unit}`)}</title>
              <rect x={x0} y={y1} width={w} height={GRADE_H} fill={gradeColor((b.final_grade ?? null) as 'A' | null)} />
              {b.uid === selUid && <rect x={x0 - 1} y={y1 - 1} width={w + 2} height={H - 18} fill="none" stroke="#1F5FBF" strokeWidth={2} data-testid="chain-sel" />}
              {GROUPS.map((g) => {
                const p = Math.max(0, b.groups[g] ?? 0);
                if (!p) return null;
                const r = <rect key={g} x={x0} y={cy(acc + p)} width={w} height={cy(acc) - cy(acc + p)} fill={CAUSE_COLORS[g]} data-group={g} />;
                acc += p;
                return r;
              })}
              {b.value != null && (
                <rect x={x0} y={y3 + IDX_H / 2 - Math.max(0, b.value) / vmax * (IDX_H / 2)} width={w}
                  height={Math.max(0.5, Math.abs(b.value) / vmax * (IDX_H / 2))} fill="#5B6470" opacity={0.8} />
              )}
              {cw >= 16 && (i === 0 || b.pos % 5 === 0) && <text x={x0 + w / 2} y={H - 4} fontSize={9} textAnchor="middle" fill="var(--muted)">{b.pos}</text>}
            </g>
          );
        })}
        <line x1={LABEL_W} x2={W} y1={y3 + IDX_H / 2} y2={y3 + IDX_H / 2} stroke="var(--line)" />
        <ChainHover slot={slot} H={H} />
        {span && (() => { const a = slot(span[0]), b = slot(span[1]); return a && b ? <rect x={Math.min(a[0], b[0])} width={Math.max(1, Math.max(a[1], b[1]) - Math.min(a[0], b[0]))} y={0} height={H} fill="#1F5FBF" opacity={0.08} data-testid="chain-span-shade" /> : null; })()}
      </svg>
      <div className="row small chart-sel" style={{ minHeight: 28 }}>
        {span && <span className="row" style={{ gap: 6 }} data-testid="chain-span">{wd('baro.chain.span', {}, '선택:')} <b>{lab(spanUids(span)[0] ?? span[0])} ~ {lab(spanUids(span).slice(-1)[0] ?? span[1])}</b> {wn('baro.chain.spanN', { n: spanUids(span).length }, <>({spanUids(span).length}개)</>)}
          <button type="button" className="btn sm" onClick={() => open(spanUids(span)[0] ?? span[0])}>{wd('baro.chain.openBar', {}, 'Bar 보기에서 열기')}</button>
          <button type="button" className="btn sm" onClick={() => zoomTo(spanUids(span))}>{wd('baro.chain.zoomSpan', {}, '이 구간 확대')}</button>
          <button type="button" className="btn sm" aria-label={wd('baro.chain.letGoAria', {}, '선택 해제')} onClick={() => letGo()}>{wd('baro.chain.letGo', {}, '해제')}</button></span>}
      </div>
      {!Lk.hosted && <div className="small muted" data-testid="chain-hint">← bar 1 (먼저 쌓은 bar) · 나중에 쌓은 bar → · 휠 = 페이지 · {keyName()}+휠 = 확대 · Shift+휠·끌기 = 이동 · 클릭 = 선택 · 두 번 클릭 = ④ Bar 보기 · Home = 전체</div>}
    </>
  );
}

/** The pointer's bar on the chain (MULTIWINDOW 4.1 표시 겹): only this line re-renders when the pointer moves. */
function ChainHover({ slot, H }: { slot: (uid: string) => number[] | null; H: number }) {
  const hover = useLinkPointer(useWinLink(), (p) => p.uid);
  const sl = hover ? slot(hover) : null;
  return sl ? <line data-testid="chain-hover" x1={(sl[0] + sl[1]) / 2} x2={(sl[0] + sl[1]) / 2} y1={0} y2={H} stroke="#1C1F24" strokeWidth={1} /> : null;
}
