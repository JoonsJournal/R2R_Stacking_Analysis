// 7단계 차례 1 걸음 3-2 (S7_차례1_걸음3_걸음0 §2 · §3): the equipment × model grid — three canvases (the body · the top
// head · the left head — rc8 CompareGrid's frame) drawing the five cell states (ramp.look), the lines in the order the view
// gives (order.arrange). It speaks only in rows · columns · cells: what a pick or a menu means (the fence, the detail pane)
// is the window's (3-3) — never core's. The gestures are GRID_MAP's: Ctrl + wheel zooms both axes (the cells keep their shape) · a drag
// marks a region (a click lets it go — Esc is the frame's one place, ARCH_05 6.7) · ↑ ↓ a row, ← → a cell · + − zoom; a plain wheel scrolls. Canvas: the check reads data-* (rows · cols ·
// the states' counts · the picked · the region · ready) — like rc8's cmp-grid.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ink } from '../../lib/theme';
import { keyName, wheelZooms } from '../../lib/interaction';
import { t as term } from '../../core/terms';
import { arrange, type View } from './order';
import { floor, labelOn, look, seq } from './ramp';
import { BAND_W, cellAt, cellPx, counts, HEAD_H, inRegion, MAX_Z, NAME_W, region, regionLines, scaleTop, step, type At, type Region } from './geom';
import { cellKey, type Cell, type GridData, type Line } from './types';
import { drawGlyph, type GlyphSet } from '../../lib/glyphs';
import { useCanvasEpoch } from '../../lib/canvasKeep';

export type GridHit = { kind: 'cell'; row: string; col: string } | { kind: 'row'; row: string } | { kind: 'col'; col: string };
export type GridMenu = { place: 'cell' | 'row' | 'col' | 'region' | 'empty'; rows: string[]; cols: string[] };
export type GridMods = { ctrl: boolean; shift: boolean };
/** A word in a band: its text and how strongly it is said. */
export type Mark = { text: string; tone: 'strong' | 'mid' | 'muted' };
const CB_H = 18, BAND_CHIP = 16, VERD_W = 168; // (U-175: the cause verdict's column — a chip a row)

type Props = {
  /** U-186 ①: a column's picture letter (map A's phenomena — none: the name only). */
  colGlyph?: (col: string) => { set: GlyphSet; k: string } | null;
  data: GridData; view: View;
  /** 검토 S7-57e §2-1: rc8's [맞춤] — a new number = back to the whole grid in the box (zoom 1) · the cell size told back (rc8's size words) */
  fitNonce?: number; onCell?: (kx: number, ky: number) => void;
  /** Picked cells (cellKey) · rows · columns — drawn with the pick's ring. */
  picked?: { cells?: string[]; rows?: string[]; cols?: string[] };
  onPick?: (hit: GridHit, mods: GridMods) => void;
  onDouble?: (hit: GridHit) => void;
  /** Enter on the cursor's cell (none: as a click). */
  onEnter?: (hit: GridHit) => void;
  onMenu?: (at: GridMenu, x: number, y: number) => void;
  /** The frame's tooltip (BodyProps.tip). */
  tip?: (lines: string[] | null, x: number, y: number) => void;
  tipLines?: (row: Line, col: Line, cell: Cell | undefined) => string[];
  /** U-180 §2-2: a column head's tooltip (the frame's) — none: no tooltip there. */
  colTip?: (col: Line) => string[];
  label?: string;
  /** A band at the rows' right (S7-30 §2 ①): one share per row (0 ~ 1 · null = none) — e.g. map A's 'rolls with any phenomenon'. */
  band?: { title: string; of?: (l: Line) => number | null; label?: (l: Line) => Mark | null; tip?: (l: Line) => string[] };
  /** A strip under the cells (걸음 5): one mark per column (the split's column words) and its tooltip. */
  colBand?: { label: (l: Line) => Mark | null; tip?: (l: Line) => string[] };
  /** U-175 (검토 S7-85c §4): the cause analysis's latest verdict a row — a chip at the rows' right (its side's sign + short
   *  words — not by colour alone) · its tooltip · pressed: onPress (the cause window on its rolls). */
  verdict?: { title: string; of: (l: Line) => { icon: string; text: string } | null; tip?: (l: Line) => string[]; onPress?: (l: Line) => void };
  /** U-175: the cells the verdict's phenomena point at (cellKey) — a small ring in the cell's corner. */
  rings?: Set<string>;
  /** The scale (걸음 4-2): lo ~ hi of the values; `flip` when higher is better (the bad side stays red — U-155). None: 0 ~ the largest share. */
  scale?: { lo: number; hi: number; flip?: boolean };
};

const PICK = '#1F5FBF';

export function EqGrid({ data, view, picked, onPick, onDouble, onEnter, onMenu, tip, tipLines, colTip, label, band, colBand, scale, fitNonce = 0, onCell, verdict, rings, colGlyph }: Props) {
  const { rows, cols } = useMemo(() => arrange(data, view), [data, view]);
  const sc = useMemo(() => scale ?? { lo: 0, hi: scaleTop(data, rows, cols), flip: false }, [scale, data, rows, cols]);
  const n = useMemo(() => counts(data, rows, cols), [data, rows, cols]);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 480 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: Math.max(240, el.clientWidth), h: Math.max(200, el.clientHeight) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [z, setZ] = useState(1);
  const bw = band ? BAND_W : 0, vw = verdict ? VERD_W : 0;
  const k = cellPx(size.w, size.h, rows.length, cols.length, z, bw + vw), { kx, ky } = k;
  useEffect(() => { if (fitNonce) { setZ(1); body.current?.scrollTo(0, 0); } }, [fitNonce]);
  const onCellR = useRef(onCell); onCellR.current = onCell;
  useEffect(() => { onCellR.current?.(Math.round(kx), Math.round(ky)); }, [kx, ky]);
  const W = cols.length * kx, H = rows.length * ky, WC = W + bw + vw, HC = H + (colBand ? CB_H : 0); // (WC × HC: the body canvas — the cells, the row band, the column strip)
  const [scroll, setScroll] = useState({ x: 0, y: 0 });
  const [cursor, setCursor] = useState<At | null>(null);
  const [reg, setReg] = useState<Region | null>(null);
  const [ready, setReady] = useState(0);
  const pc = useMemo(() => new Set(picked?.cells ?? []), [picked]);
  const pr = useMemo(() => new Set(picked?.rows ?? []), [picked]);
  const pk = useMemo(() => new Set(picked?.cols ?? []), [picked]);

  const body = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null), top = useRef<HTMLCanvasElement>(null), left = useRef<HTMLCanvasElement>(null);
  const cvEpoch = useCanvasEpoch(); // (검토 S7-163d B: drawn again after the GPU lost the canvas · the page shown again)
  useEffect(() => {
    const dpr = window.devicePixelRatio || 1;
    const prep = (c: HTMLCanvasElement | null, w: number, h: number) => {
      if (!c) return null;
      c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.max(1, Math.round(h * dpr)); c.style.width = `${w}px`; c.style.height = `${h}px`;
      const x = c.getContext('2d');
      if (!x) return null;
      x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h); return x;
    };
    const gx = kx > 6 ? 1 : 0, gy = ky > 6 ? 1 : 0, small = Math.min(kx, ky), text = ink('#1C1F24'), soft = ink('#8A929C');
    const g = prep(cv.current, WC, HC);
    if (g) {
      g.font = `${Math.min(11, Math.max(8, Math.floor(ky / 2)))}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle';
      rows.forEach((r, i) => cols.forEach((c, j) => {
        // (the words need room both ways: as wide as LABEL_MIN_PX and 14 px tall)
        const x = j * kx, y = i * ky, w = kx - gx, h = ky - gy, raw = data.cells[cellKey(r.id, c.id)], cell = sc.flip && raw?.v != null ? { ...raw, v: sc.lo + sc.hi - raw.v } : raw, lk = look(cell, sc.lo, sc.hi, ky >= 14 ? kx : 0);
        if (lk.fill) { g.globalAlpha = lk.alpha; g.fillStyle = lk.fill; g.fillRect(x, y, w, h); g.globalAlpha = 1; }
        if (lk.hatch) {
          g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.strokeStyle = soft; g.lineWidth = 1;
          for (let d = -h; d < w; d += 4) { g.beginPath(); g.moveTo(x + d, y + h); g.lineTo(x + d + h, y); g.stroke(); }
          g.restore();
        }
        if (lk.dashed && small >= 6) { g.save(); g.setLineDash([2, 2]); g.strokeStyle = soft; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); g.restore(); }
        if (lk.label && small >= 14) { g.fillStyle = lk.hatch ? text : labelOn(lk.fill, text); g.fillText(lk.label, x + w / 2, y + h / 2); }
        if (pc.has(cellKey(r.id, c.id))) { g.strokeStyle = PICK; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, w - 2, h - 2); }
        if (rings?.has(cellKey(r.id, c.id)) && small >= 6) { // (U-175: the verdict points here — a ring on a white halo, seen on any fill)
          const rr = Math.max(2, Math.min(4, small / 4)), cx = x + w - rr - 2, cy = y + rr + 2;
          g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); g.lineWidth = 1.5; g.strokeStyle = text; g.stroke();
        }
      }));
      rows.forEach((r, i) => { if (pr.has(r.id)) { g.strokeStyle = PICK; g.lineWidth = 2; g.strokeRect(1, i * ky + 1, W - 2, Math.max(1, ky - 2)); } });
      cols.forEach((c, j) => { if (pk.has(c.id)) { g.strokeStyle = PICK; g.lineWidth = 2; g.strokeRect(j * kx + 1, 1, Math.max(1, kx - 2), H - 2); } });
      if (reg) {
        g.save(); g.setLineDash([4, 3]); g.strokeStyle = PICK; g.lineWidth = 1.5;
        g.strokeRect(reg.j0 * kx + 0.75, reg.i0 * ky + 0.75, (reg.j1 - reg.j0 + 1) * kx - 1.5, (reg.i1 - reg.i0 + 1) * ky - 1.5); g.restore();
      }
      if (cursor) { g.strokeStyle = text; g.lineWidth = 1; g.strokeRect(cursor.j * kx + 0.5, cursor.i * ky + 0.5, kx - 1, ky - 1); }
      if (colBand) { // (걸음 5: one mark per column under the cells)
        g.textAlign = 'center'; g.font = '11px system-ui';
        cols.forEach((c, j) => { const m = colBand.label(c); if (!m || !m.text) return; // (검토 S7-34 §1-4: a chip in the word's tone — the legend line names it)
          g.fillStyle = m.tone === 'strong' ? seq(1, 0, 1) : m.tone === 'mid' ? text : soft; const cw = Math.max(4, Math.min(16, kx - 2)); g.fillRect(j * kx + (kx - cw) / 2, H + 3, cw, CB_H - 6); });
        g.textAlign = 'left';
      }
      if (band) { // (each row's share as a bar — the ramp's colour · the number when the row is tall enough)
        const x0 = W + 8, len = bw - 48;
        g.textAlign = 'left';
        const toneInk = (m: Mark) => (m.tone === 'strong' ? seq(1, 0, 1) : m.tone === 'mid' ? text : soft);
        if (band.label) rows.forEach((r, i) => { const m = band.label!(r); if (!m || !m.text || m.text === '—') return; g.fillStyle = toneInk(m);
          if (ky < 9) { g.fillRect(x0, i * ky, BAND_CHIP, Math.max(2, ky - 1)); return; } // (rows too low for words: a chip in the word's tone, 16 px wide — the legend line and its tooltip say it · 검토 S7-34 §1-4)
          g.font = `${m.tone === 'strong' ? 'bold ' : ''}${Math.min(11, Math.max(8, ky - 2))}px system-ui`; g.fillText(m.text, x0, i * ky + ky / 2); });
        else rows.forEach((r, i) => { const v = band.of?.(r); if (v == null) return;
          g.fillStyle = seq(floor() + (1 - floor()) * Math.max(0, Math.min(1, v)), 0, 1); g.fillRect(x0, i * ky + (ky > 6 ? 1 : 0), Math.max(1, len * v), ky - (ky > 6 ? 2 : 0));
          if (ky >= 10) { g.fillStyle = text; g.fillText(`${Math.round(v * 100)} %`, x0 + len + 4, i * ky + ky / 2); } });
      }
      if (verdict) { // (U-175: the chip — sign + words, cut to the column)
        const x0 = W + bw + 6, room = vw - 10;
        // (검토 S7-145 §2: rows lower than the words — the words overlapped the next rows: the sign alone, the rest in the tooltip)
        const fs = Math.min(11, ky - 2), words = fs >= 8;
        g.textAlign = 'left'; g.font = `${Math.max(6, fs)}px system-ui`;
        rows.forEach((r, i) => { const v = verdict.of(r); if (!v) return;
          if (!words) { if (ky >= 4) { g.fillStyle = text; g.fillText(v.icon, x0, i * ky + ky / 2); } return; }
          let s = `${v.icon} ${v.text}`;
          while (s.length > 2 && g.measureText(s).width > room) s = `${s.slice(0, -2)}…`;
          g.fillStyle = text; g.fillText(s, x0, i * ky + ky / 2); });
      }
    }
    const t = prep(top.current, WC, HEAD_H);
    if (t) {
      t.font = `${Math.min(11, Math.max(8, kx - 2))}px system-ui`;
      const every = Math.ceil(9 / kx);
      cols.forEach((c, j) => {
        if (kx < 9 && j % every !== 0 && !pk.has(c.id)) return;
        t.fillStyle = pk.has(c.id) ? PICK : ink('#5B6470');
        // (U-186 ① · 걸음 0 §4 #1: a phenomenon column's picture letter at the label's foot, upright — the label moves along its slant)
        const gk = kx >= 14 ? colGlyph?.(c.id) ?? null : null, GS = 14;
        if (gk) drawGlyph(t, gk.set, gk.k, j * kx + kx / 2 - GS / 2, HEAD_H - GS - 2, GS, { actual: pk.has(c.id) ? PICK : ink('#5B6470'), design: ink('#8A93A0'), hit: '#C2410C', fill: ink('#5B6470') });
        t.save(); t.translate(j * kx + kx / 2 + 3, HEAD_H - 4); t.rotate(-Math.PI / 3); t.fillText(c.label ?? c.id, gk ? GS + 6 : 0, 0); t.restore();
      });
      if (band) { t.fillStyle = ink('#5B6470'); t.textBaseline = 'bottom'; t.fillText(band.title, W + 8, HEAD_H - 4); }
      if (verdict) { t.fillStyle = ink('#5B6470'); t.textBaseline = 'bottom'; t.fillText(verdict.title, W + bw + 6, HEAD_H - 4); }
    }
    const l = prep(left.current, NAME_W, H);
    if (l) {
      l.font = `${Math.min(11, Math.max(8, ky - 2))}px system-ui`; l.textBaseline = 'middle';
      const every = Math.ceil(9 / ky);
      rows.forEach((r, i) => {
        if (ky < 9 && i % every !== 0 && !pr.has(r.id)) return;
        l.fillStyle = pr.has(r.id) ? PICK : text; l.fillText(r.label ?? r.id, 4, i * ky + ky / 2);
      });
    }
    setReady((x) => x + 1);
  }, [cvEpoch, data, rows, cols, sc, kx, ky, W, WC, H, HC, pc, pr, pk, reg, cursor, band, colBand, verdict, rings, bw, vw]);

  const zoomTo = (nz: number, ax = (size.w - NAME_W) / 2, ay = (size.h - HEAD_H) / 2) => { // (the point under (ax, ay) stays)
    const el = body.current, z2 = Math.max(1, Math.min(MAX_Z, nz)), k2 = cellPx(size.w, size.h, rows.length, cols.length, z2);
    if (!el) { setZ(z2); return; }
    const cx = (el.scrollLeft + ax) / kx, cy = (el.scrollTop + ay) / ky;
    setZ(z2);
    requestAnimationFrame(() => { el.scrollLeft = cx * k2.kx - ax; el.scrollTop = cy * k2.ky - ay; });
  };
  useEffect(() => {
    const el = body.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (!wheelZooms(e)) return; // (a plain wheel scrolls)
      e.preventDefault();
      const rr = el.getBoundingClientRect();
      zoomTo(z * (e.deltaY > 0 ? 0.8 : 1.25), e.clientX - rr.left, e.clientY - rr.top);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });

  const at = (e: { clientX: number; clientY: number }) => {
    const rr = cv.current?.getBoundingClientRect();
    return rr ? cellAt(e.clientX - rr.left, e.clientY - rr.top, k, rows.length, cols.length) : null;
  };
  const hitOf = (a: At): GridHit => ({ kind: 'cell', row: rows[a.i].id, col: cols[a.j].id });
  const mods = (e: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }): GridMods => ({ ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey });
  const menuAt = (a: At | null, x: number, y: number) => {
    if (!onMenu) return;
    if (a && reg && inRegion(reg, a)) { onMenu({ place: 'region', ...regionLines(rows, cols, reg) }, x, y); return; }
    if (a) onMenu({ place: 'cell', rows: [rows[a.i].id], cols: [cols[a.j].id] }, x, y);
    else onMenu({ place: 'empty', rows: [], cols: [] }, x, y);
  };
  const drag = useRef<{ from: At; x: number; y: number; moved: boolean } | null>(null);
  /** U-175: the row whose verdict chip is under (x, y) — the column right of the band. */
  const verdictAt = (e: { clientX: number; clientY: number }): Line | null => {
    if (!verdict) return null;
    const rr = cv.current?.getBoundingClientRect(), x = e.clientX - (rr?.left ?? 0), i = Math.floor((e.clientY - (rr?.top ?? 0)) / ky);
    return x >= W + bw && x < W + bw + vw && rows[i] && verdict.of(rows[i]) ? rows[i] : null;
  };
  const shown = WC > size.w - NAME_W || HC > size.h - HEAD_H;
  const lineAt = (e: React.MouseEvent<HTMLCanvasElement>, axis: 'row' | 'col') => {
    const rr = e.currentTarget.getBoundingClientRect(), v = axis === 'row' ? e.clientY - rr.top : e.clientX - rr.left;
    const idx = Math.floor(v / (axis === 'row' ? ky : kx));
    return axis === 'row' ? rows[idx]?.id : cols[idx]?.id;
  };
  const headPick = (axis: 'row' | 'col') => (e: React.MouseEvent<HTMLCanvasElement>) => {
    const id = lineAt(e, axis);
    if (id && onPick) onPick(axis === 'row' ? { kind: 'row', row: id } : { kind: 'col', col: id }, mods(e));
  };
  const headMenu = (axis: 'row' | 'col') => (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const id = lineAt(e, axis);
    if (!id || !onMenu) return;
    const many = axis === 'row' ? (pr.has(id) ? [...pr] : [id]) : (pk.has(id) ? [...pk] : [id]); // (the picked ones, if this is one of them)
    onMenu(axis === 'row' ? { place: 'row', rows: many, cols: [] } : { place: 'col', rows: [], cols: many }, e.clientX, e.clientY);
  };

  return (
    <div ref={box} className="eqgrid" data-testid="eqgrid-box" style={{ position: 'relative', width: '100%', height: '100%', minHeight: 200,
      display: 'grid', gridTemplateColumns: `${NAME_W}px minmax(0, 1fr)`, gridTemplateRows: `${HEAD_H}px minmax(0, 1fr)` }}>
      <div className="small muted" data-testid="eqgrid-hint" style={{ alignSelf: 'end', padding: '0 4px 4px' }}>
        {ky < 9 ? term('baro.eqgrid.hint.zoom', { key: keyName() }) : null}{/* (S7-30 §2 ③: rows too low for their names) */}
      </div>
      <div style={{ overflow: 'hidden' }}>
        <canvas ref={top} data-testid="eqgrid-cols" style={{ display: 'block', transform: `translateX(${-scroll.x}px)`, cursor: 'pointer' }}
          onClick={headPick('col')} onContextMenu={headMenu('col')}
          onPointerMove={(e) => { if (!colTip || !tip) return; const c = cols.find((x) => x.id === lineAt(e, 'col')); tip(c ? colTip(c) : null, e.clientX, e.clientY); }}
          onPointerLeave={() => { if (colTip) tip?.(null, 0, 0); }} />
      </div>
      <div style={{ overflow: 'hidden' }}>
        <canvas ref={left} data-testid="eqgrid-rows" style={{ display: 'block', transform: `translateY(${-scroll.y}px)`, cursor: 'pointer' }}
          onClick={headPick('row')} onContextMenu={headMenu('row')}
          onPointerMove={(e) => { if (!band?.tip || !tip) return; const id = lineAt(e, 'row'), r = rows.find((x) => x.id === id); if (r) tip(band.tip(r), e.clientX, e.clientY); }} // (검토 S7-34 §1-4: the row's split word and why — on its name too)
          onPointerLeave={() => band?.tip && tip?.(null, 0, 0)} />
      </div>
      <div ref={body} tabIndex={0} role="grid" aria-label={label} aria-rowcount={rows.length} aria-colcount={cols.length}
        style={{ overflow: shown ? 'auto' : 'hidden', outline: 'none' }}
        onScroll={(e) => setScroll({ x: e.currentTarget.scrollLeft, y: e.currentTarget.scrollTop })}
        onContextMenu={(e) => { if (e.target !== e.currentTarget) return; e.preventDefault(); onMenu?.({ place: 'empty', rows: [], cols: [] }, e.clientX, e.clientY); }} // (outside the cells: the window's empty place — 📌 · its options)
        onKeyDown={(e) => {
          if (e.key.startsWith('Arrow')) { e.preventDefault(); setCursor(step(cursor, e.key, rows.length, cols.length)); return; }
          if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomTo(z * 1.25); return; }
          if (e.key === '-') { e.preventDefault(); zoomTo(z * 0.8); return; }
          if (e.key === 'Enter' && cursor && (onEnter || onPick)) { e.preventDefault(); if (onEnter) onEnter(hitOf(cursor)); else onPick?.(hitOf(cursor), mods(e)); return; } // (prevented: not a frame command too)
          if ((e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) && cursor) {
            e.preventDefault();
            const rr = cv.current?.getBoundingClientRect();
            menuAt(cursor, (rr?.left ?? 0) + cursor.j * kx + kx / 2, (rr?.top ?? 0) + cursor.i * ky + ky / 2);
          }
        }}>
        <canvas ref={cv} data-testid="eqgrid" data-rows={rows.length} data-cols={cols.length} data-first={rows.slice(0, 5).map((r) => r.id).join(',')} data-k={`${kx}x${ky}`} data-z={z.toFixed(2)}
          data-states={JSON.stringify(n)} data-first-row={rows[0]?.id ?? ''} data-first-col={cols[0]?.id ?? ''}
          data-picked={(picked?.cells?.length ?? 0) + (picked?.rows?.length ?? 0) + (picked?.cols?.length ?? 0)}
          data-region={reg ? `${reg.i1 - reg.i0 + 1}x${reg.j1 - reg.j0 + 1}` : ''} data-cursor={cursor ? `${cursor.i},${cursor.j}` : ''}
          data-ready={ready > 0 ? '1' : '0'} data-verdicts={verdict ? rows.filter((r) => verdict.of(r)).length : undefined} data-rings={rings?.size}
          style={{ display: 'block', touchAction: 'none' }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            const a = at(e);
            if (!a) { const vr = verdictAt(e); if (vr) verdict?.onPress?.(vr); return; } // (U-175: the chip pressed → the cause window)
            drag.current = { from: a, x: e.clientX, y: e.clientY, moved: false };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const d = drag.current, a = at(e);
            if (d) {
              if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 4) d.moved = true;
              if (d.moved && a) { setReg(region(d.from, a)); tip?.(null, 0, 0); return; }
            }
            if (!a && colBand?.tip && tip) { const rr = cv.current?.getBoundingClientRect(), y = e.clientY - (rr?.top ?? 0), j = Math.floor((e.clientX - (rr?.left ?? 0)) / kx);
              if (y >= H && cols[j]) { tip(colBand.tip(cols[j]), e.clientX, e.clientY); return; } }
            if (!a && verdict?.tip && tip) { const vr = verdictAt(e); if (vr) { tip(verdict.tip(vr), e.clientX, e.clientY); return; } }
            if (!a && band?.tip && tip) { const rr = cv.current?.getBoundingClientRect(), x = e.clientX - (rr?.left ?? 0), i = Math.floor((e.clientY - (rr?.top ?? 0)) / ky);
              if (x >= W && rows[i]) { tip(band.tip(rows[i]), e.clientX, e.clientY); return; } }
            if (!a || !tip) { tip?.(null, 0, 0); return; }
            const r = rows[a.i], c = cols[a.j], cell = data.cells[cellKey(r.id, c.id)];
            tip(tipLines ? tipLines(r, c, cell) : [`${r.id} · ${c.id}`], e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            const d = drag.current;
            drag.current = null;
            if (!d || d.moved) return;
            const a = at(e);
            setReg(null);
            if (a) { setCursor(a); onPick?.(hitOf(a), mods(e)); }
          }}
          onDoubleClick={(e) => { const a = at(e); if (a) onDouble?.(hitOf(a)); }}
          onContextMenu={(e) => { e.preventDefault(); menuAt(at(e), e.clientX, e.clientY); }}
          onPointerLeave={() => tip?.(null, 0, 0)} />
      </div>
    </div>
  );
}
