// Period filter (wire_02_roll): datetime inputs + bars-per-time-bin histogram with a brush.
// No presets (spec). Times are naive local wall-clock values (lib/brush.ts); the brush is drawn in
// pixels of the measured width (no viewBox scaling), ends snap to bin edges (Alt = free), a click
// without dragging clears the filter, and every change reaches the URL after 150 ms.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RollMatrix } from '../../api';
import {
  type BrushAxis, type DragKind, dragRange, hitKind, parseLocal, pxToTime, queryToRange, type Range, rangeToQuery,
  timeToPx, toInputValue,
} from '../../lib/brush';
import { useWinWords, useWinWordsNode } from '../../lib/winStore';

const H = 46, BAR_H = 32, PAD = 10;
const pad2 = (n: number) => String(n).padStart(2, '0');

export default function PeriodFilter({ m, from, to, onChange, clickClears = true }: {
  m: RollMatrix; from: string | null; to: string | null; onChange: (from: string | null, to: string | null) => void;
  /** 5단계 차례 3-가 걸음 7 (review S5-3): false in a 2판 window — a plain press no longer clears the period (cleared by
   *  the quick menu · Esc); the old frame keeps rc8's press. */
  clickClears?: boolean;
}) {
  const w = useWinWords(), wn = useWinWordsNode(); // (5단계 차례 3-가 걸음 13: the terms' words in a 2판 window — rc8's in the old frame)
  const h = m.hist;
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.max(200, el.clientWidth)));
    ro.observe(el);
    setWidth(Math.max(200, el.clientWidth));
    return () => ro.disconnect();
  }, []);
  const frozen = useRef<BrushAxis | null>(null); // axis at pointer-down (layout may shift while results load)
  const axLive: BrushAxis = useMemo(() => {
    const t0 = h.start ? parseLocal(h.start) : 0;
    const binMs = h.bin_minutes * 60000;
    return { t0, t1: t0 + Math.max(1, h.counts.length) * binMs, binMs, width, pad: PAD };
  }, [h.start, h.bin_minutes, h.counts.length, width]);
  const ax = frozen.current ?? axLive;

  // committed range (URL) and the live range while dragging / typing
  const committed = useMemo(() => queryToRange(ax, from, to), [ax, from, to]);
  const [live, setLive] = useState<Range | null>(null);
  const range = live ?? committed;
  const filtered = !!(from || to) || !!live;
  const timer = useRef(0);
  const push = (r: Range | null, now = false) => {
    window.clearTimeout(timer.current);
    const go = () => {
      const [f, t] = r ? rangeToQuery(ax, r) : [null, null];
      onChange(f, t);
    };
    if (now) go(); else timer.current = window.setTimeout(go, 150);
  };
  // drop the live range once the URL caught up with it
  useEffect(() => { setLive(null); }, [from, to]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const drag = useRef<{ kind: DragKind; tDown: number; start: Range | null; x: number; moved: boolean } | null>(null);
  // pointer x in axis pixels: the rendered box may differ from the measured width for a frame
  const localX = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return ((e.clientX - r.left) / Math.max(1, r.width)) * (frozen.current ?? axLive).width;
  };

  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const x = localX(e);
    frozen.current = axLive;
    const kind = hitKind(ax, filtered ? range : null, x);
    drag.current = { kind, tDown: pxToTime(ax, x), start: filtered ? range : null, x, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId); // keep receiving moves outside the window
  };
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const dr = drag.current;
    if (!dr) return;
    const x = localX(e);
    if (!dr.moved && Math.abs(x - dr.x) < 3) return;
    dr.moved = true;
    const r = dragRange(ax, dr.kind, dr.start, dr.tDown, pxToTime(ax, x), !e.altKey);
    setLive(r);
    push(r);
  };
  const onUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const dr = drag.current;
    drag.current = null;
    const a = ax;
    frozen.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (!dr) return;
    if (!dr.moved) { if (clickClears) { setLive(null); push(null, true); } return; } // click = clear the filter (rc8 — not in a 2판 window)
    const r = dragRange(a, dr.kind, dr.start, dr.tDown, pxToTime(a, localX(e)), !e.altKey);
    setLive(r);
    push(r, true);
  };
  const typed = (k: 0 | 1, v: string) => {
    const t = parseLocal(v);
    if (!Number.isFinite(t)) return;
    const r: Range = k === 0 ? [t, Math.max(range[1], t + 60000)] : [Math.min(range[0], t), t + 60000];
    setLive(r);
    push(r);
  };

  const maxC = Math.max(1, ...h.counts);
  const [lo, hi] = range;
  const px = (t: number) => timeToPx(ax, t);
  const multiDay = ax.t1 - ax.t0 > 2 * 86400000;
  const lab = (t: number) => { const d = new Date(t); return `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}${multiDay ? '' : ` ${pad2(d.getHours())}:00`}`; };
  const ticks = [ax.t0, (ax.t0 + ax.t1) / 2, ax.t1];

  return (
    <section className="panel mx-period" aria-label={w('baro.mx.period.aria', {}, '기간 필터')}>
      <span className="panel-title">{w('baro.mx.period', {}, '기간')}</span>
      <input aria-label={w('baro.mx.period.from', {}, '시작')} type="datetime-local" className="select sm" value={toInputValue(lo)} onChange={(e) => typed(0, e.target.value)} />
      <span className="muted">~</span>
      <input aria-label={w('baro.mx.period.to', {}, '끝')} type="datetime-local" className="select sm" value={toInputValue(hi - 1000)} onChange={(e) => typed(1, e.target.value)} />
      <div ref={box} style={{ flex: '1 1 420px', minWidth: 0 }}>
        <svg viewBox={`0 0 ${width} ${H}`} preserveAspectRatio="none" style={{ width: '100%', height: H, display: 'block', touchAction: 'none', cursor: 'crosshair', userSelect: 'none' }}
          role="img" aria-label={w('baro.mx.period.brush', {}, '시간대별 생산 bar 수 히스토그램과 선택 구간(브러시) — 드래그 = 구간, 클릭 = 해제, Alt = 스냅 해제')}
          data-testid="period-brush" data-t0={toInputValue(ax.t0)} data-bin-minutes={h.bin_minutes} data-bins={h.counts.length} data-width={ax.width}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}
          onPointerCancel={() => { drag.current = null; frozen.current = null; setLive(null); }}>
          {h.counts.map((c, i) => {
            const a = ax.t0 + i * ax.binMs;
            const x = px(a), w = Math.max(1, px(a + ax.binMs) - x - 1);
            const inside = a + ax.binMs / 2 >= lo && a + ax.binMs / 2 < hi;
            const bh = (c / maxC) * (BAR_H - 2);
            return <rect key={i} x={x} y={BAR_H - bh} width={w} height={bh} fill={!filtered || inside ? '#8FB0E2' : '#D9DCE1'} />;
          })}
          {filtered && (
            <g data-testid="brush-range" data-from={toInputValue(lo)} data-to={toInputValue(hi - 1000)}>
              <rect x={px(lo)} y={0} width={Math.max(1, px(hi) - px(lo))} height={36} fill="#1F5FBF" fillOpacity={0.06} stroke="#1F5FBF" strokeWidth={1.2} style={{ cursor: 'grab' }} />
              <rect x={px(lo) - 4} y={9} width={8} height={18} rx={2} fill="#1F5FBF" style={{ cursor: 'ew-resize' }} />
              <rect x={px(hi) - 4} y={9} width={8} height={18} rx={2} fill="#1F5FBF" style={{ cursor: 'ew-resize' }} />
            </g>
          )}
          {ticks.map((t, k) => (
            <text key={k} x={px(t)} y={H - 2} fontSize={9} fill="#5B6470" fontFamily="system-ui"
              textAnchor={k === 0 ? 'start' : k === 2 ? 'end' : 'middle'}>{lab(t)}</text>
          ))}
        </svg>
      </div>
      <span className="small muted" data-testid="period-count" style={{ minWidth: 118, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{wn('baro.mx.period.count', { a: m.n_rolls, b: m.n_rolls_total, n: m.n_bars }, <>롤 {m.n_rolls}/{m.n_rolls_total} · bar {m.n_bars}</>)}</span>
    </section>
  );
}
