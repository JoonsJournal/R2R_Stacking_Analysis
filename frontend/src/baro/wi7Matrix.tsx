// 걸음 0 판 7 ④ · 8 §1 (rc9 · switch wi7matrix): the roll matrix inside the what-if window — rows = the scope's rolls (in roll order),
// cells = each roll's bars in order (left = the roll's first bar). [지금 | 가정 | 바뀐 것만] (first: 바뀐 것만): the grade's colour now ·
// assumed · or raised (blue ▲) / lowered (orange ▼) / the same (faint). One canvas drawn once per data · size · button (no rAF loop).
// A cell = that bar picked · a row's name = that roll's changed bars picked. The answer's own bars (grade0 · grade1) — no server change.
import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../core/terms';
import { GRADE_COLORS } from '../lib/grade';
import { PLATE_BL, PLATE_OR } from '../lib/cardPlate';
import { gaugeOf } from '../lib/glyphs';

export type WiBar = { uid: string; roll: string; grade0: string; grade1: string };
export type WiMode = 'now' | 'after' | 'diff';
export type WiRow = { roll: string; bars: WiBar[]; changed: number };

const ORDER = 'ABCD';
/** −1 raised (better) · 1 lowered · 0 the same. */
export const moved = (b: WiBar) => Math.sign(ORDER.indexOf(b.grade1) - ORDER.indexOf(b.grade0));

/** The rows in roll order (as the answer lists them) · optionally the most changed first · the counts ▲ · ▼ · per grade now. */
export function wiRows(bars: WiBar[], byChanged = false): { rows: WiRow[]; up: number; down: number; now: Record<string, number> } {
  const m = new Map<string, WiRow>(), now: Record<string, number> = {};
  let up = 0, down = 0;
  for (const b of bars) {
    const r = m.get(b.roll) ?? { roll: b.roll, bars: [], changed: 0 };
    r.bars.push(b); m.set(b.roll, r);
    const k = moved(b); if (k < 0) up++; if (k > 0) down++; if (k) r.changed++;
    now[b.grade0] = (now[b.grade0] ?? 0) + 1;
  }
  const rows = [...m.values()];
  if (byChanged) rows.sort((a, b) => b.changed - a.changed);
  return { rows, up, down, now };
}

/** A cell's width: (the panel − the names) ÷ the longest roll's bars · at least 3 px (wider than the panel → it scrolls). */
export const cellW = (panel: number, names: number, longest: number) => Math.max(3, Math.floor((panel - names) / Math.max(1, longest)));

const NAME = 56, ROW = 16, MAXROWS = 24;
/** A row's short name (걸음 0 §1 'R01 …' — the rolls' own names share their long heads; the order is the roll order) */
const short = (i: number) => `R${String(i + 1).padStart(2, '0')}`;

/** 걸음 0 판 8 §3: the twist gauge's colour — the glyph gauge's fifths of the data set (0 · none → faint · 5 → strong orange). */
// (검토 S8-20 G7-1: 1 ~ 3 = grey of rising depth · 4 ~ 5 = orange — '주황 = 큼' reads at a glance, as 판 8: dark = none · orange = large)
export const twistInk = (pct: number | null | undefined): string => {
  const g = gaugeOf(pct);
  if (g == null || g === 0) return 'rgba(127,127,127,0.12)';
  return g >= 4 ? (g === 5 ? 'rgba(251,146,60,1.00)' : 'rgba(251,146,60,0.65)') : `rgba(150,150,150,${(0.18 + 0.14 * g).toFixed(2)})`;
};

export function Wi7Matrix({ bars, onBar, onRoll, onWindow, twist }: { bars: WiBar[]; onBar?: (uid: string) => void; onRoll?: (uids: string[]) => void; onWindow?: () => void;
  /** 판 8 §3 (an M1 result): per bar the twist's place now · assumed (%) — a [비틀림] metric drawn as two grids */ twist?: Record<string, [number | null, number | null]> | null }) {
  const [mode, setMode] = useState<WiMode>('diff');
  const [metric, setMetric] = useState<'grade' | 'twist'>('grade');
  const tw = metric === 'twist' && twist ? twist : null;
  const [byChanged, setByChanged] = useState(false);
  const [all, setAll] = useState(false);
  const [w, setW] = useState(600);
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null);
  const L = useMemo(() => wiRows(bars, byChanged), [bars, byChanged]);
  const rows = all ? L.rows : L.rows.slice(0, MAXROWS);
  const longest = rows.reduce((m, r) => Math.max(m, r.bars.length), 1), cw = cellW(w, NAME, longest), W = NAME + cw * longest, H1 = rows.length * ROW, GAP = 18, H = tw ? 2 * (H1 + GAP) : H1;
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(200, el.clientWidth))); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { // (drawn once per data · size · button)
    const c = cv.current; if (!c) return;
    const r = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(W * r); c.height = Math.round(H * r); c.style.width = `${W}px`; c.style.height = `${H}px`;
    const x = c.getContext('2d'); if (!x) return;
    x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, W, H);
    const fg = getComputedStyle(c).color || '#888';
    x.font = '11px system-ui'; x.textBaseline = 'middle';
    if (tw) { // (판 8 §3: two grids — now above · assumed below — the same rolls and bar order · colour = the twist gauge)
      [0, 1].forEach((side) => {
        const y0 = side * (H1 + GAP);
        x.fillStyle = fg; x.fillText(side ? t('baro.wi7.m4.after') : t('baro.wi7.m4.now'), 2, y0 + GAP / 2);
        rows.forEach((row, i) => {
          x.fillStyle = fg; x.fillText(short(i), 2, y0 + GAP + i * ROW + ROW / 2);
          row.bars.forEach((b, j) => { x.fillStyle = twistInk(tw[b.uid]?.[side]); x.fillRect(NAME + j * cw, y0 + GAP + i * ROW + 2, Math.max(1, cw - 1), ROW - 4); });
        });
      });
      return;
    }
    rows.forEach((row, i) => {
      x.fillStyle = fg; x.fillText(short(i), 2, i * ROW + ROW / 2);
      row.bars.forEach((b, j) => {
        const k = moved(b), X0 = NAME + j * cw, Y0 = i * ROW + 2;
        if (mode === 'diff') { x.fillStyle = k < 0 ? PLATE_BL : k > 0 ? PLATE_OR : 'rgba(127,127,127,0.18)'; }
        else x.fillStyle = GRADE_COLORS[(mode === 'now' ? b.grade0 : b.grade1) as keyof typeof GRADE_COLORS] ?? '#888';
        x.fillRect(X0, Y0, Math.max(1, cw - 1), ROW - 4);
        if (mode === 'diff' && k && cw > 9) { x.fillStyle = '#fff'; x.fillText(k < 0 ? '▲' : '▼', X0 + cw / 2 - 4, i * ROW + ROW / 2); }
      });
    });
  }, [rows, mode, cw, W, H, tw, H1]);
  const at = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const b = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top;
    const yy = tw ? (py % (H1 + GAP)) - GAP : py; if (yy < 0) return;
    const row = rows[Math.floor(yy / ROW)]; if (!row) return;
    if (px < NAME) { onRoll?.(row.bars.filter((q) => moved(q)).map((q) => q.uid)); return; }
    const bar = row.bars[Math.floor((px - NAME) / cw)]; if (bar) onBar?.(bar.uid);
  };
  const btn = (m: WiMode, k: string) => <button key={m} type="button" className={`core-btn t-body${mode === m ? ' on' : ''}`} data-testid={`wi7-m4-${m}`} aria-pressed={mode === m} onClick={() => setMode(m)}>{t(k)}</button>;
  return (
    <div data-testid="wi7-p4" data-metric={tw ? 'twist' : 'grade'} data-mode={mode} data-up={L.up} data-down={L.down} data-rows={L.rows.length}>
      <div className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 }}>
        {twist && <><button type="button" className={`core-btn t-body${metric === 'grade' ? ' on' : ''}`} data-testid="wi7-m4-grade" aria-pressed={metric === 'grade'} onClick={() => setMetric('grade')}>{t('baro.wi7.m4.grade')}</button>
          <button type="button" className={`core-btn t-body${metric === 'twist' ? ' on' : ''}`} data-testid="wi7-m4-twist" aria-pressed={metric === 'twist'} onClick={() => setMetric('twist')}>{t('baro.wi7.m4.twist')}</button><span style={{ width: 8 }} /></>}
        {!tw && <>{btn('now', 'baro.wi7.m4.now')}{btn('after', 'baro.wi7.m4.after')}{btn('diff', 'baro.wi7.m4.diff')}</>}
        <span className="muted">{t(tw ? 'baro.wi7.m4.twistLegend' : 'baro.wi7.m4.legend')}</span>
        {L.rows.length > MAXROWS && <button type="button" className="core-btn t-body" data-testid="wi7-m4-order" onClick={() => setByChanged((v) => !v)}>{t(byChanged ? 'baro.wi7.m4.byRoll' : 'baro.wi7.m4.byChanged')}</button>}
      </div>
      <div ref={box} style={{ overflowX: 'auto' }}>
        <canvas ref={cv} data-testid="wi7-m4-canvas" onClick={at} style={{ display: 'block', cursor: 'pointer' }} />
      </div>
      <div className="row muted" style={{ gap: 8, marginTop: 4, alignItems: 'center' }}>
        <span>{t('baro.wi7.m4.axis')}</span>
        {L.rows.length > MAXROWS && !all && <button type="button" className="core-btn t-body" data-testid="wi7-m4-more" onClick={() => setAll(true)}>{t('baro.wi7.m4.more', { n: L.rows.length - MAXROWS })}</button>}
        {onWindow && <button type="button" className="core-btn t-body" style={{ marginLeft: 'auto' }} data-testid="wi7-m4-window" onClick={onWindow}>{t('baro.wi7.m4.window')}</button>}
      </div>
    </div>
  );
}
