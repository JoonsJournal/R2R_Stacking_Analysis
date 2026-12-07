// ④ 추세 띠 (PLAN bar 1.2 · 1.3, T2 · T3; was the 사건 띠 B2): a band between the 3D and the profiles on the same
// layer axis — six lanes T md · T cd · S · W · Z · J with each lane's trend segments (flat grey, up red, down blue,
// thicker the steeper, end caps; jitter up dashed) and its events (● 꺾임 · ■ 계단 · · 튐), the decisive layers ◆
// at the left and the layer grade band with its changes ▶ at the right. Without [분석 표시] only the grade band and
// its changes. A segment: hover = it alone strong with its numbers; click = chosen (the 3D shows its layers, the
// profiles shade them, the cause panel lists it); a point = its layer; `[` `]` the previous / next event or
// decisive layer, with Shift the previous / next trend segment; Esc or an empty place = let go; the heads = 넓게
// 보기 (a name per lane). An index card makes its lanes stand out. The marks are the common ones (K6, MarkLayer).
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { BarDetail, BarSegments, DecisiveLayer, TrendSegment } from '../../api';
import { decisiveMarks, eventMarks, gradeMarks, type Mark, type MarkKind, stopLayers } from '../../lib/marks';
import { MarkLayer } from '../../components/MarkLayer';
import { store as keep } from '../../lib/browserStore';
import { GRADE_COLORS, layerGrade } from '../../lib/grade';
import { Lko } from '../../lib/labels';
import { CARD_LANES, chooseSeg, LANES, railWidth, releaseSeg, sameSeg, segStyle, segTitle, stepSeg } from '../../lib/trend';
import { panBy, wheelFactor, wheelPan, zoomAt } from '../../lib/chartNav';
import { countUse, wheelZooms } from '../../lib/interaction';
import { rangeOf, setRange3d } from '../../lib/layerRange';
import { useContext } from 'react';
import { BarHostContext, useBarNow, useBarSet, useBarUI } from '../../lib/barHost';
import { useUI } from '../../store';
import type { LayerYMap } from './LayerProfiles';

const HEAD = 0; // the lane heads sit above the first layer (the profiles' top margin)
const GRADE_W = 8;

export function EventRail(props: { detail: BarDetail; segs: BarSegments | null; yMap: LayerYMap | null; on: boolean; decisive?: DecisiveLayer[] | null;
  recurring?: { layer: number; signal: string; n_bars: number; n_roll: number }[] | null }) {
  const box = useRef<HTMLDivElement>(null);
  const wide = useUI((s) => s.railWide);
  const [h, setH] = useState(400);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setH(el.clientHeight));
    ro.observe(el);
    setH(el.clientHeight);
    return () => ro.disconnect();
  }, []);
  return <div ref={box} className="event-rail-box" style={{ flexBasis: railWidth(wide) }}>{h > 0 && <Rail {...props} height={h} wide={wide} />}</div>;
}

function Rail({ detail, segs, yMap, height, on, decisive = null, wide, recurring = null }: {
  detail: BarDetail; segs: BarSegments | null; yMap: LayerYMap | null; height: number; on: boolean; decisive?: DecisiveLayer[] | null; wide: boolean;
  recurring?: { layer: number; signal: string; n_bars: number; n_roll: number }[] | null;
}) {
  // (검토 S7-56b §1-2 · B9: in a 2판 window — 층 성분 — the layer · the segment · the range are the window's host's (the group's);
  //  the old frame: the old store as before (no host — the same values))
  const hosted = !!useContext(BarHostContext);
  const set = useBarSet();
  const now = useBarNow();
  const sel = useBarUI('selectedLayer');
  const selSeg = useBarUI('selSeg');
  const weak = useUI((s) => s.railWeak);
  const spikes = useUI((s) => s.railSpike);
  const hide = useUI((s) => s.railHide);
  const card = useBarUI('storyIndex'); // (moved — the host's in a 2판 window)
  const [hover, setHover] = useState<TrendSegment | null>(null);
  const z = detail.layers.layer_idx;
  const n = z.length;
  const W = railWidth(wide);
  const y1 = yMap?.y1 ?? height - 12, yN = yMap?.yN ?? 14;
  const yOf = (layer: number) => (n > 1 ? y1 + ((layer - z[0]) / (z[n - 1] - z[0] || 1)) * (yN - y1) : y1);
  const go = (layer: number) => { const i = z.indexOf(layer); if (i >= 0) set({ selectedLayer: i }); };
  // RC5 2.5 the rail's wheel: plain = the page; the zoom key = the 3D range about the mouse; Shift = move that range
  const svgEl = useRef<SVGSVGElement | null>(null);
  useEffect(() => {
    const el = svgEl.current;
    if (!el || n < 2) return;
    const full: [number, number] = [z[0], z[n - 1]];
    const wheel = (e: WheelEvent) => {
      const zoomIt = wheelZooms(e);
      if (!zoomIt && !e.shiftKey) return;
      e.preventDefault();
      const r = rangeOf(z, { sectionMode: now('sectionMode'), layerRange: now('layerRange') });
      if (zoomIt) {
        countUse('rail.key.zoom+wheel');
        const y = e.clientY - el.getBoundingClientRect().top, at = z[0] + ((y - y1) / (yN - y1 || 1)) * (z[n - 1] - z[0]);
        const nr = zoomAt(r, full, at, wheelFactor(e.deltaY), 3);
        setRange3d(z, nr ? [Math.round(nr[0]), Math.round(nr[1])] : null, set);
      } else {
        const nr = panBy(r, full, -wheelPan(r, full, e.deltaX || e.deltaY), 3);
        if (nr) setRange3d(z, [Math.round(nr[0]), Math.round(nr[1])], set);
      }
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [z, n, y1, yN]);
  const laneX = (i: number) => (wide ? 22 + i * 34 : 12 + i * 12); // 12 px apart: the heads (two lines) do not touch
  const gradeX = W - GRADE_W - 2;
  const laneOf = (metric: string) => LANES.findIndex((l) => l.metric === metric);
  const focus = card ? CARD_LANES[card] ?? null : null;
  const pick = (s: TrendSegment) => { set(chooseSeg(s, z, { sectionMode: now('sectionMode'), layerRange: now('layerRange'), selSeg: now('selSeg') })); };
  const letGo = () => { const s0 = now('selSeg'); if (s0) set(releaseSeg(s0)); };
  // K6: the common marks — grade changes always, events and decisive layers with [분석 표시]
  const marks = useMemo(() => [...gradeMarks(detail), ...(on ? [...decisiveMarks(decisive),
    ...eventMarks(segs).filter((m) => (spikes || m.kind !== 'spike') && !hide.includes(String(m.data?.signal)))] : [])],
  [detail, on, segs, decisive, spikes, hide]);
  const stops = useMemo(() => stopLayers(marks), [marks]);
  const segments = useMemo(() => (on ? (segs?.segments ?? []).filter((x) => !hide.includes(x.metric)) : []), [on, segs, hide]);
  useEffect(() => {  // [ ] events / decisive layers; Shift = trend segments; Esc = let go of the segment
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
      if (hosted && !svgEl.current?.closest('.core-win.active')) return; // (2판: the keys of the window in use only — two 층 성분 windows do not both move)
      if (e.key === 'Escape' && now('selSeg')) { e.stopImmediatePropagation(); letGo(); return; } // (one step a press: the layer profiles' Esc must not clear the range it restores — RC7 묶음 5)
      if (!on || (e.key !== '[' && e.key !== ']' && e.key !== '{' && e.key !== '}')) return;
      const dir = e.key === ']' || e.key === '}' ? 1 : -1;
      if (e.shiftKey || e.key === '{' || e.key === '}') {
        const from = now('selSeg')?.k0 ?? (sel != null ? z[sel] : dir > 0 ? -Infinity : Infinity);
        const t = stepSeg(segments, from, dir);
        if (t) { pick(t); e.preventDefault(); }
        return;
      }
      if (!stops.length) return;
      const cur = sel != null ? z[sel] : dir > 0 ? -Infinity : Infinity;
      const t = dir > 0 ? stops.find((l) => l > cur) : [...stops].reverse().find((l) => l < cur);
      if (t != null) { go(t); e.preventDefault(); }
    };
    // (검토 S7-136: capture — the frame's Esc (bubble, registered first) lets go of the current one and the render that follows took
    //  this listener off mid-dispatch: a part-of-the-bar segment needed two presses. Here first: one press lets go of the segment.)
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });
  // events on their signal's lane, decisive ◆ at the left edge, grade ▶ beside the grade band
  const lane = (k: MarkKind, m?: Mark) => {
    if (k === 'grade') return gradeX - 5;
    if (k === 'decisive') return 4.5;
    const i = laneOf(String(m?.data?.signal ?? 'tilt_md'));
    return laneX(Math.max(0, i));
  };
  const nEvents = marks.filter((m) => m.kind === 'kink' || m.kind === 'step' || m.kind === 'spike').length;
  const dimmed = (metric: string, s?: TrendSegment) => (hover ? !(s && hover === s) : focus ? !focus.includes(metric) : false);
  // the layer grade band (DB grade, else ours)
  const band = useMemo(() => {
    const out: { y0: number; y1: number; c: string }[] = [];
    const pitch = n > 1 ? Math.abs(yOf(z[1]) - yOf(z[0])) : 4;
    for (let i = 0; i < n; i++) {
      const g = layerGrade(detail, i).grade;
      if (!g) continue;
      const y = yOf(z[i]);
      out.push({ y0: y - pitch / 2, y1: y + pitch / 2, c: GRADE_COLORS[g] });
    }
    return out;
  }, [detail, n, y1, yN]); // eslint-disable-line react-hooks/exhaustive-deps
  const nSeg = segments.filter((s) => { const st = segStyle(s, weak); return st && !st.hidden; }).length;
  return (
    <svg ref={svgEl} width={W} height={height} className="event-rail" data-testid="event-rail" data-on={on ? 1 : 0} data-events={nEvents}
      data-segments={nSeg} data-wide={wide ? 1 : 0} role="img" aria-label="추세 띠 — 지표별 추세 구간, 사건, 등급"
      onClick={(e) => { if (e.target === e.currentTarget) letGo(); }}>
      {/* the heads: one letter per lane (넓게 보기: the name) — a click switches the width */}
      <g data-testid="rail-head" style={{ cursor: 'pointer' }} onClick={() => { const v = !wide; keep('ui.railWide', v ? '1' : null); set({ railWide: v }); }}>
        <rect x={0} y={0} width={W} height={Math.max(10, Math.min(y1, yN) - 2)} fill="transparent" />
        {on && LANES.map((l, i) => (
          <text key={l.metric} x={laneX(i)} y={HEAD + 10} fontSize={wide ? 9 : 11} fontWeight={600} textAnchor="middle" fill={dimmed(l.metric) ? '#B8BEC7' : '#3D4550'} data-testid="rail-head-lane">
            <title>{Lko(l.metric)}</title>
            {/* (12/1 — 넓게 보기: six letters on one line ran over the next lane (34 px apart) → two lines of three, as the narrow heads' two) */}
            {wide ? Lko(l.metric).slice(0, 3).trim() : l.head}
            {wide && Lko(l.metric).slice(3, 6).trim() ? <tspan x={laneX(i)} dy={10}>{Lko(l.metric).slice(3, 6).trim()}</tspan> : null}
            {!wide && l.sub ? <tspan x={laneX(i)} dy={9} fontSize={8} fontWeight={400}>{l.sub}</tspan> : null}
          </text>
        ))}
      </g>
      {on && LANES.map((l, i) => (
        <line key={l.metric} x1={laneX(i)} x2={laneX(i)} y1={Math.min(y1, yN)} y2={Math.max(y1, yN)} stroke="var(--border)" strokeWidth={0.5} />
      ))}
      {band.map((b, i) => <rect key={i} x={gradeX} width={GRADE_W} y={Math.min(b.y0, b.y1)} height={Math.abs(b.y1 - b.y0) + 0.5} fill={b.c} />)}
      {sel != null && sel < n && <line x1={0} x2={W} y1={yOf(z[sel])} y2={yOf(z[sel])} stroke="#1F5FBF" strokeWidth={1} />}
      {selSeg && [selSeg.k0, selSeg.k1].map((k) => (  // the chosen segment's start and end, across the rail
        <g key={k} data-testid="rail-sel-edge">
          <line x1={0} x2={W} y1={yOf(k)} y2={yOf(k)} stroke="#1C1F24" strokeDasharray="3 2" />
          <text x={W - GRADE_W - 4} y={yOf(k) - 2} fontSize={8} textAnchor="end" fill="#1C1F24">{k}</text>
        </g>
      ))}
      {segments.map((s, j) => {
        const st = segStyle(s, weak);
        const i = laneOf(s.metric);
        if (!st || i < 0) return null;
        const x = laneX(i), ya = yOf(s.k_start), yb = yOf(s.k_end);
        const chosen = sameSeg(selSeg, s);
        const op = st.opacity * (dimmed(s.metric, s) && !chosen ? 0.25 : 1);
        return (
          <g key={j} data-testid={st.hidden ? 'rail-seg-hidden' : 'rail-seg'} data-metric={s.metric} data-class={s.class} data-k0={s.k_start} data-k1={s.k_end} data-chosen={chosen ? 1 : 0}
            style={{ cursor: 'pointer' }} opacity={op} onMouseEnter={() => setHover(s)} onMouseLeave={() => setHover(null)}
            onClick={(e) => { e.stopPropagation(); if (chosen) letGo(); else pick(s); }}>
            <title>{segTitle(s)}</title>
            <line x1={x} x2={x} y1={ya} y2={yb} stroke="transparent" strokeWidth={9} />
            <line x1={x} x2={x} y1={ya} y2={yb} stroke={st.color} strokeWidth={chosen ? st.width + 1.5 : st.width} strokeDasharray={st.dash ?? undefined} />
            {st.caps && [ya, yb].map((y, q) => <line key={q} x1={x - 4} x2={x + 4} y1={y} y2={y} stroke={st.color} strokeWidth={1.5} />)}
          </g>
        );
      })}
      {(recurring ?? []).map((r, i) => (  // K3: an event recurring in the roll — a ring around it (◎), shown always (fix 25)
        <circle key={`rec${i}`} cx={laneX(Math.max(0, laneOf(r.signal)))} cy={yOf(r.layer)} r={6.5} fill="none" stroke="#7A4FD0" strokeWidth={1.5} data-testid="rail-recurring">
          <title>{`${r.layer}층 — 이 롤 ${r.n_bars}/${r.n_roll} bar 에서 반복`}</title></circle>))}
      <MarkLayer marks={marks} axis={{ orientation: 'vertical', px: yOf, lane }} onPick={(layer, m) => {  // X1: an event / grade change → its chain
        go(layer);
        if (m.kind === 'kink' || m.kind === 'step') set({ explain: { of: 'event', layer } });
        else if (m.kind === 'grade') set({ explain: { of: 'grade', layer } });
      }} />
      {hover && (
        <text data-testid="rail-hover" x={4} y={Math.max(y1, yN) + 10} fontSize={8} fill="#1C1F24">{hover.k_start}~{hover.k_end}층</text>
      )}
    </svg>
  );
}

/** T3 options (분석 표시 ▾): weak trends drawn faint, the spikes, each lane on / off. */
export function RailOptions() {
  const weak = useUI((s) => s.railWeak);
  const spikes = useUI((s) => s.railSpike);
  const hide = useUI((s) => s.railHide);
  const set = useUI((s) => s.set);
  return (
    <details className="menu rail-opts" data-testid="rail-opts">
      <summary className="btn sm" title="추세 띠 옵션">▾</summary>
      <div className="menu-pop">
        <label className="row small" style={{ gap: 4 }}><input type="checkbox" data-testid="rail-weak" checked={weak} onChange={(e) => set({ railWeak: e.target.checked })} /> 약한 신호 (2 &lt; |t| ≤ 3, 옅게)</label>
        <label className="row small" style={{ gap: 4 }}><input type="checkbox" data-testid="rail-spike" checked={spikes} onChange={(e) => set({ railSpike: e.target.checked })} /> 튐 (Spike)</label>
        <span className="small muted">줄</span>
        {LANES.map((l) => (
          <label key={l.metric} className="row small" style={{ gap: 4 }}>
            <input type="checkbox" data-testid="rail-lane" data-metric={l.metric} checked={!hide.includes(l.metric)}
              onChange={(e) => set({ railHide: e.target.checked ? hide.filter((m) => m !== l.metric) : [...hide, l.metric] })} /> {Lko(l.metric)}</label>))}
      </div>
    </details>
  );
}
