// ③ roll matrix (wire_02_roll): rows = rolls, columns = position in the roll with bar 1 (roll start,
// stacked first) on the left, the latest on the right (PLAN roll 1.2: every roll screen reads left → right in time). Canvas rendering with its own viewport (wheel = vertical, Shift+wheel =
// horizontal, Ctrl+wheel = zoom), column-mean profile on top, roll means and minimap on the right.
import { ink } from '../../lib/theme';
import { TipWho } from '../../shell/TipWho';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RollMatrix } from '../../api';
import type { Limits } from '../../lib/colors';
import { fmt, rollCode, rollLabel, SHAPE_KO } from '../../lib/format';
import { countUse, keyName, wheelZooms } from '../../lib/interaction';
import { store, stored } from '../../lib/nav';
import { axisLabel, cellTip, colStep, fitKx, FLAG, meanCi, timeStep } from './matrixUtil';
import { cellColors, colorOf, NG_FILL, type Scale, shapeCss } from '../../lib/matrixColor';
import { GRADE_COLORS, GRADES } from '../../lib/grade';
import { currentCut, pLe } from '../../lib/qualityCut';
import { CAUSE_COLORS } from '../../lib/palette';
import { useWinWords, useWinWordsNode } from '../../lib/winStore';
import { useCanvasEpoch } from '../../lib/canvasKeep';

const ROW_PX = 24; // 22 px cell + 2 px gap (wireframe)
const MAX_H = 480;
const PROFILE_H = 62;
const AXIS_H = 30;
const MINI_W = 96;
const MINI_H = 66;
// row headers: line 1 = roll code (13 characters fixed width, never cut), line 2 = start time; rows lower
// than TWO_LINE_PX show the code only (the tooltip has the rest). The width is dragged and kept per browser.
const CODE_FONT = "11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
const CODE_CHARS = 13;
const COUNT_W = 34; // the bar count at the right of the header
const TWO_LINE_PX = 20;
const HEAD_MAX = 320;
let codeW13 = 0;
const codeW: Record<string, number> = {};
function headMin(font = CODE_FONT): number {  // the width 13 code characters need, measured once (per font — 걸음 12: a 2판 window's 12 px)
  if (font === CODE_FONT && codeW13) return codeW13 + COUNT_W + 8;
  if (!codeW[font]) {
    const ctx = document.createElement('canvas').getContext('2d');
    if (ctx) { ctx.font = font; codeW[font] = Math.ceil(ctx.measureText('0'.repeat(CODE_CHARS)).width); } else codeW[font] = 90;
  }
  if (font === CODE_FONT) codeW13 = codeW[font];
  return codeW[font] + COUNT_W + 8;
}

interface View { vx: number; vy: number; kx: number; ky: number }
interface Sel { d0: number; d1: number; xa: number; xb: number }

export interface Selection { cells: number[]; rows: number }




function niceStep(span: number, n: number): number {
  const raw = span / Math.max(1, n);
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw) ?? raw;
}

function setup(c: HTMLCanvasElement | null, w: number, h: number): CanvasRenderingContext2D | null {
  if (!c || w <= 0 || h <= 0) return null;
  const dpr = window.devicePixelRatio || 1;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    c.style.width = `${w}px`;
    c.style.height = `${h}px`;
  }
  const ctx = c.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return ctx;
}

export default function MatrixPanel({ m, scale, dim, lim, order, selectedRolls, editMode, onRowHeader, onCell, onSelect, demo, cellMode = 'final', causeOverlay = false, rowMarks, repMarks, maxH, selUid = null, pointer, onContext, onTip, cellArrow, onDouble, api, inFrame = false, blocked, paint, axisMax, compact = false, onEdge, keysActive, narrow = false, rowPx }: {
  m: RollMatrix; scale: Scale | null; dim: boolean; lim: Limits | null; order: number[]; selectedRolls: string[];
  editMode: boolean; onRowHeader: (row: number, mods?: { ctrl: boolean; shift: boolean }) => void; onCell: (cell: number, mods?: { ctrl: boolean; shift: boolean }) => void;
  /** 5단계 차례 3-가 걸음 6 (a 2판 window — the old frame gives none): the group's pointer — the bar pointed at goes out
   *  (`set`), another window's comes in (`sub` — drawn as the hovered cell; the body is not drawn again) · a right click (the
   *  frame's quick menu — a cell index, -1 elsewhere; the old frame: the browser's menu and rc8's press). */
  pointer?: { set: (uid: string | null) => void; sub: (f: (uid: string | null) => void) => () => void };
  onContext?: (at: { cell?: number; row?: number; cells?: number[] }, x: number, y: number) => void; // (걸음 9: the place pressed — a cell · a row head · a column's cells)
  /** 걸음 8 (a 2판 window): what the pointer is over in the frame's tooltip (a cell's lines · a row head's) — rc8's own box
   *  and the head's browser title are not drawn · a double click = the detail pane on that bar (U-43). */
  onTip?: (lines: string[] | null, x: number, y: number) => void;
  /** 만약 보기 ⑤ (검토 S7-152a §1-5): per cell (the cells' order) a grade made better (1 · ▲) or worse (−1 · ▼) by the assumption — drawn
   *  at the cell's bottom-right, only where the cell is big enough. */
  cellArrow?: ArrayLike<number> | null;
  onDouble?: (cell: number) => void;
  /** 걸음 9 (a 2판 window): what the window's commands ask of the drawing — the whole view · the region let go. */
  api?: { current: { fit: () => void; clearRegion: () => void } | null };
  /** A 2판 window (review S5-4 ⑥ ⑧): no buttons of its own (− · + · 맞춤 · 선택 해제 — the frame's tool row · quick menu ·
   *  keys) and no help line (the [?] map) — the region's numbers stay. */
  inFrame?: boolean;
  /** True while the frame has something on top (a menu · a dialog) — its Esc · keys first (UI_02 — Esc one step). */
  blocked?: () => boolean;
  /** 걸음 12 (a 2판 window): its colours and canvas fonts by the theme's names — rc8's literals given (`ink` · `font`);
   *  the old frame gives none: rc8's picture exactly. */
  paint?: { ink: (c: string) => string; font: (f: string) => string };
  /** 3-나 (a band of a mixed pick): the columns' extent shared by the bands (the same column width in each) — none: its own. */
  axisMax?: number;
  /** 3-나: a band that is not the one in use — no column profile and no minimap (the old frame: never). */
  compact?: boolean;
  /** 3-나 걸음 4: ↑ past the first row · ↓ past the last — the next band takes it (at the column position x, axis units). */
  onEdge?: (dir: 1 | -1, x: number) => void;
  /** 3-나 걸음 4: whose keys these are when there are bands (the band holding the current bar) — none: the pointer over it. */
  keysActive?: boolean;
  /** 3-나 걸음 5 (review S5-5 ⑦ · S5-6: a window under 720 px): no minimap · the three captions short (the long words their
   *  tooltip) · the grade bars on the right kept. The old frame: never. */
  narrow?: boolean;
  /** 3-나 걸음 5 (note 4.2: 31 ~ 200 rolls open, the rows short): the rows' height when fitted — none: 24 px (rc8). */
  rowPx?: number;
  onSelect: (s: Selection | null) => void; demo?: boolean;
  cellMode?: 'final' | 'band'; // PLAN H6: final grade, or the layer-grade band (A at the bottom … up the stack)
  maxH?: number; // L1: the height the divider gave the matrix (px, this browser)
  causeOverlay?: boolean; // H8 원인 겹치기: a B-or-worse cell gets its main factor group's colour as an underline
  /** 7단계 차례 7 걸음 2 (a 2판 window — R6): a phenomenon's state per roll id — a ● at the head of a row where it came out (the
   *  old frame: none — nothing drawn, the head as it was). */
  rowMarks?: Record<string, string>;
  /** rc6 걸음 4 (2판 only): ★ ◆ ◇ per roll id — the representative roll · the most different (a letter · its tooltip line). */
  repMarks?: Record<string, { sym: string; tip: string }>;
  selUid?: string | null; // S3: the bar seen on ④ — outlined (and brought into view once)
}) {
  // (걸음 12: a 2판 window's colours · fonts by name — none given: rc8's, exactly)
  const paintR = useRef(paint); paintR.current = paint;
  const inkP = (c: string) => (paintR.current ? paintR.current.ink(c) : ink(c));
  const rawP = (c: string) => (paintR.current ? paintR.current.ink(c) : c);
  const fontP = (x: string) => (paintR.current ? paintR.current.font(x) : x);
  const w = useWinWords(), wn = useWinWordsNode(); // (걸음 13: the terms' words in a 2판 window — rc8's in the old frame, its JSX as it was)
  const wrap = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLCanvasElement>(null);
  const head = useRef<HTMLCanvasElement>(null);
  const means = useRef<HTMLCanvasElement>(null);
  const prof = useRef<HTMLCanvasElement>(null);
  const axis = useRef<HTMLCanvasElement>(null);
  const mini = useRef<HTMLCanvasElement>(null);
  const miniImg = useRef<HTMLCanvasElement | null>(null);
  // a cell's index by its uid — one table per answer (3-나 걸음 5 · review S5-4 ⑨: another window's pointer comes often; the bands
  // hold thousands of cells — indexOf on each was the cost)
  const cellOf = useMemo(() => new Map(m.cells.uid.map((u, i) => [u, i] as const)), [m]);
  const idx = useCallback((u: string | null | undefined) => (u ? cellOf.get(u) ?? -1 : -1), [cellOf]);
  const view = useRef<View>({ vx: 0, vy: 0, kx: 27, ky: ROW_PX });
  const sel = useRef<Sel | null>(null);
  const hoverCell = useRef<number>(-1);
  const frame = useRef<number>(0);
  const timings = useRef<number[]>([]);
  const [W, setW] = useState(864);
  const [tip, setTip] = useState<{ x: number; y: number; cell: number } | null>(null);
  const [selInfo, setSelInfo] = useState<Selection | null>(null);
  const minHead = () => headMin(paint ? paint.font(CODE_FONT) : CODE_FONT);
  const [HW0, setHW] = useState(() => Math.min(HEAD_MAX, Math.max(minHead(), Number(stored('mxHeadW')) || 150)));
  const HW = Math.max(HW0, minHead()); // (a 2판 window's bigger code font: never narrower than its codes)
  const labels = useMemo(() => { const ids = m.rows.map((r) => r.roll_id); return m.rows.map((r) => rollLabel(r.roll_id, ids)); }, [m.rows]);

  const nRows = order.length;
  const H = Math.max(rowPx ? 30 : 120, Math.min(maxH ?? MAX_H, nRows * (rowPx ?? ROW_PX)));
  // (3-나 걸음 5: a band's fit — the bands' shared extent, 95 % of their rolls in bar order — and its own whole extent to scroll to)
  const xFit = Math.max(1e-9, axisMax ?? (m.axis.max || 1));
  const xMax = Math.max(xFit, m.axis.max || 1);
  const colors = useMemo(() => cellColors(m, scale, dim), [m, scale, dim]);
  const disp = useMemo(() => { const d = new Int32Array(m.rows.length).fill(-1); order.forEach((r, i) => { d[r] = i; }); return d; }, [order, m.rows.length]);
  // cell indices per API row, sorted by x0 (for hit tests and visible-range drawing)
  const byRow = useMemo(() => {
    const lists: number[][] = m.rows.map(() => []);
    m.cells.row.forEach((r, i) => lists[r].push(i));
    return lists.map((l) => Int32Array.from(l.sort((a, b) => m.cells.x0[a] - m.cells.x0[b])));
  }, [m]);
  const selSet = useMemo(() => new Set(selectedRolls), [selectedRolls]);
  const lims = useCallback(() => {
    const kxMin = fitKx(m.col_mode, W, xFit);
    const kxMax = m.col_mode === 'bar' ? Math.max(kxMin, 120) : kxMin * 200;
    const kyMin = Math.min(ROW_PX, H / Math.max(1, nRows));
    return { kxMin, kxMax, kyMin, kyMax: 60 };
  }, [W, H, xFit, nRows, m.col_mode]);
  const clamp = useCallback((v: View): View => {
    const l = lims();
    const kx = Math.min(l.kxMax, Math.max(l.kxMin, v.kx));
    const ky = Math.min(l.kyMax, Math.max(l.kyMin, v.ky));
    return {
      kx, ky,
      vx: Math.max(0, Math.min(Math.max(0, xMax - W / kx), v.vx)),
      vy: Math.max(0, Math.min(Math.max(0, nRows - H / ky), v.vy)),
    };
  }, [lims, xMax, W, H, nRows]);

  // ---------------------------------------------------------------- drawing
  const draw = useCallback(() => {
    const t0 = performance.now();
    const { vx, vy, kx, ky } = view.current;
    const c = m.cells;
    const sx = (x: number) => (x - vx) * kx; // roll 1.2: left = stacked first (bar 1), right = the latest
    const d0 = Math.max(0, Math.floor(vy));
    const d1 = Math.min(nRows - 1, Math.ceil(vy + H / ky));
    const xLeft = vx + W / kx;
    let causeLines = 0; // H8 underlines drawn (data-cause-lines, for the tests)
    let eventDots = 0; // C2 event dots drawn (data-event-dots)
    let dummyMarks = 0; // U-133: dummy bands / corner marks drawn (data-dummy-marks)
    let arrows = 0; // (만약 보기 ⑤: ▲ ▼ drawn — data-arrows)
    // main
    const ctx = setup(main.current, W, H);
    if (ctx) {
      const gapY = ky >= 8 ? 2 : 0;
      for (let d = d0; d <= d1; d++) {
        const r = order[d];
        const list = byRow[r];
        const y = (d - vy) * ky;
        const h = ky - gapY;
        for (let k = 0; k < list.length; k++) {
          const i = list[k];
          const x0 = c.x0[i], x1 = c.x1[i];
          if (x1 < vx || x0 > xLeft) continue;
          const left = sx(x0), right = sx(x1);
          const gapX = right - left >= 8 ? (m.col_mode === 'cum' ? 1 : 2) : 0;
          const w = right - left - gapX;
          const f = c.flags[i];
          const ng = (f & FLAG.NG) !== 0;
          ctx.fillStyle = ng ? NG_FILL : colors[i];
          const ratio = !ng && cellMode === 'band' && m.kind === 'grade' ? c.grade_ratio?.[i] : null;
          if (ratio) {  // layer-grade band: the shares stacked from the bottom (grades only get worse up the stack)
            let yy = y + h;
            for (let j = 0; j < GRADES.length; j++) {
              const hh = ratio[j] * h;
              if (hh <= 0) continue;
              ctx.fillStyle = GRADE_COLORS[GRADES[j]];
              ctx.fillRect(left + gapX / 2, yy - hh, Math.max(w, 0.6), hh);
              yy -= hh;
            }
          } else if (w >= 8 && h >= 8 && ctx.roundRect) {
            ctx.beginPath();
            ctx.roundRect(left + gapX / 2, y, w, h, 3);
            ctx.fill();
          } else {
            ctx.fillRect(left + gapX / 2, y, Math.max(w, 0.6), Math.max(h, 0.6));
          }
          const nd = c.dummy?.[i] ?? 0;
          if (nd > 0 && (m.col_mode === 'cum' || (m.col_mode === 'time' && c.d0?.[i] != null))) {  // U-133 (review S5-14 §3): the dummy layers stacked first — a faint hatched band in front of the cell (경과 시간: from their first row's time)
            const bl = sx(m.col_mode === 'time' ? c.d0![i]! : x0 - nd), bw = left - bl;
            if (bw > 0.5) {
              ctx.save();
              ctx.fillStyle = NG_FILL;
              ctx.fillRect(bl, y, bw, Math.max(h, 0.6));
              if (bw >= 4 && h >= 6) {  // (hatching — not colour alone)
                ctx.beginPath(); ctx.rect(bl, y, bw, h); ctx.clip();
                ctx.strokeStyle = inkP('#6B7280'); ctx.lineWidth = 1;
                ctx.beginPath();
                for (let hx = bl - h; hx < bl + bw; hx += 5) { ctx.moveTo(hx, y + h); ctx.lineTo(hx + h, y); }
                ctx.stroke();
              }
              ctx.restore();
              dummyMarks++;
            }
          }
          const fg = causeOverlay && m.kind === 'grade' && !ng ? c.final_grade?.[i] : null;
          if (fg && fg !== 'A') {  // H8: the main factor group under a cell whose grade dropped
            ctx.fillStyle = CAUSE_COLORS[c.main_group?.[i] ?? 'none'];
            ctx.fillRect(left + gapX / 2, y + h - Math.max(2, Math.min(4, h / 4)), Math.max(w, 0.6), Math.max(2, Math.min(4, h / 4)));
            causeLines++;
          }
          if (cellArrow && cellArrow[i] && w >= 4 && h >= 4) { // (만약 보기 ⑤: ▲ better · ▼ worse — a small triangle at the cell's bottom-right, its size the cell's)
            const z = Math.min(6, w * 0.6, h * 0.6), cx = left + gapX / 2 + w - z / 2 - 1, by = y + h - 1, up = cellArrow[i] > 0;
            ctx.fillStyle = inkP('#1C1F24'); ctx.beginPath();
            if (up) { ctx.moveTo(cx, by - z); ctx.lineTo(cx + z / 2, by); ctx.lineTo(cx - z / 2, by); } else { ctx.moveTo(cx - z / 2, by - z); ctx.lineTo(cx + z / 2, by - z); ctx.lineTo(cx, by); }
            ctx.closePath(); ctx.fill(); arrows++;
          }
          if (w < 8 || h < 8) continue;
          const lx = left + gapX / 2;
          // C2: the bar's events at the cell's top-right corner — restart (purple) · camera OFF (orange)
          const evs = [(f & FLAG.RESTARTS) && '#7A4FD0', (f & FLAG.CAM_OFF) && '#D9480F'].filter(Boolean) as string[];
          evs.forEach((col, q) => {
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.arc(lx + w - 3 - q * 5, y + 3, 2, 0, Math.PI * 2);
            ctx.fill();
            eventDots++;
          });
          if (ng && w >= 18 && h >= 12) {
            ctx.fillStyle = inkP('#5B6470');
            ctx.font = fontP('9px system-ui');
            ctx.textAlign = 'center';
            ctx.fillText('NG', lx + w / 2, y + h / 2 + 3);
          }
          if (c.aborted[i] >= 0) {
            const s = Math.min(9, w / 2, h / 2);
            ctx.fillStyle = inkP('#5B6470');
            ctx.beginPath();
            ctx.moveTo(lx, y); ctx.lineTo(lx + s, y); ctx.lineTo(lx, y + s); ctx.closePath();
            ctx.fill();
          }
          if (f & FLAG.MISMATCH) {
            ctx.save();
            ctx.strokeStyle = inkP('#1C1F24');
            ctx.setLineDash([3, 2]);
            ctx.lineWidth = 1;
            ctx.strokeRect(lx + 0.5, y + 0.5, w - 1, h - 1);
            ctx.restore();
          }
          if (f & FLAG.UNCERTAIN) {
            ctx.fillStyle = inkP('#1C1F24');
            ctx.font = fontP('bold 9px system-ui');
            ctx.textAlign = 'center';
            ctx.fillText('?', lx + w - 5, y + 9);
          }
          if (nd > 0 && m.col_mode !== 'cum' && m.col_mode !== 'time') {  // U-133: bar / norm axes — a small hollow square at the bottom-left corner
            ctx.save();
            ctx.strokeStyle = inkP('#1C1F24'); ctx.lineWidth = 1;
            ctx.strokeRect(lx + 2.5, y + h - 6.5, 4, 4);
            ctx.restore();
            dummyMarks++;
          }
          if (f & FLAG.SUSPECT) {
            ctx.fillStyle = inkP('#6B7280');
            ctx.beginPath();
            ctx.arc(lx + w - 3.5, y + h - 3.5, 1.6, 0, 2 * Math.PI);
            ctx.fill();
          }
        }
        // selected roll: blue outline over its extent
        if (selSet.has(m.rows[r].roll_id)) {
          ctx.strokeStyle = rawP('#1F5FBF');
          ctx.lineWidth = 2;
          const left = Math.max(0, sx(0)), right = Math.min(W, sx(m.rows[r].x_max));
          ctx.strokeRect(left + 1, y + 0.5, right - left - 2, Math.max(1, h - 1));
        }
        // epoch change between consecutive displayed rows
        if (d > 0 && m.rows[order[d - 1]].epoch_id !== m.rows[r].epoch_id) {
          ctx.save();
          ctx.strokeStyle = rawP('#6B3FA0');
          ctx.setLineDash([4, 3]);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(0, y - gapY / 2); ctx.lineTo(W, y - gapY / 2);
          ctx.stroke();
          ctx.restore();
        }
      }
      const si = idx(selUid);
      if (si >= 0 && disp[c.row[si]] >= d0 && disp[c.row[si]] <= d1) {  // S3: the bar seen on ④
        ctx.strokeStyle = rawP('#1F5FBF');
        ctx.lineWidth = 3;
        const y = (disp[c.row[si]] - vy) * ky;
        ctx.strokeRect(sx(c.x0[si]) + 1.5, y + 1.5, sx(c.x1[si]) - sx(c.x0[si]) - 3, ky - 5);
      }
      const hc = hoverCell.current;
      if (hc >= 0 && disp[c.row[hc]] >= d0 && disp[c.row[hc]] <= d1) {
        ctx.strokeStyle = inkP('#1C1F24');
        ctx.lineWidth = 2;
        const y = (disp[c.row[hc]] - vy) * ky;
        ctx.strokeRect(sx(c.x0[hc]) + 1, y + 1, sx(c.x1[hc]) - sx(c.x0[hc]) - 2, ky - 4);
      }
      const s = sel.current;
      if (s) {
        ctx.fillStyle = rawP('rgba(31,95,191,0.08)');
        ctx.strokeStyle = rawP('#1F5FBF');
        ctx.lineWidth = 1;
        const x = sx(s.xa), y = (s.d0 - vy) * ky;
        ctx.fillRect(x, y, sx(s.xb) - x, (s.d1 - s.d0 + 1) * ky);
        ctx.strokeRect(x + 0.5, y + 0.5, sx(s.xb) - x - 1, (s.d1 - s.d0 + 1) * ky - 1);
      }
    }
    // row headers: roll code / start time (two lines when rows are tall enough) · bar count
    const hctx = setup(head.current, HW, H);
    if (hctx) {
      const two = ky >= TWO_LINE_PX;
      let fits = true;
      for (let d = d0; d <= d1 && ky >= 10; d++) {
        const r = order[d];
        const row = m.rows[r];
        const top = (d - vy) * ky;
        const on = selSet.has(row.roll_id);
        const text = (two ? rollCode(row.roll_id) : labels[r]) + (row.manual.length ? ' ✎' : '');
        const y1 = two ? top + 10 : top + Math.min(ky, ROW_PX) / 2 + 4;
        hctx.textAlign = 'left';
        hctx.fillStyle = on ? rawP('#174A97') : inkP('#1C1F24');
        hctx.font = fontP(`${on ? 'bold ' : ''}${CODE_FONT}`);
        if (hctx.measureText(text).width > HW - COUNT_W - 4) fits = false;
        const MK = (rowMarks ? 12 : 0) + (repMarks ? 14 : 0); // (R6: the mark's room — only when marks are drawn · S7-52: the dot 8 px · rc6: ★ ◆ ◇)
        hctx.save();
        hctx.beginPath(); hctx.rect(0, top, HW - COUNT_W - 2 - MK, ky); hctx.clip();
        hctx.fillText(text, 0, y1);
        hctx.restore();
        if (rowMarks?.[row.roll_id] === 'hit') { hctx.fillStyle = rawP('#C2410C'); hctx.beginPath(); hctx.arc(HW - COUNT_W - 7, y1 - 4, 4, 0, Math.PI * 2); hctx.fill(); }
        const rm = repMarks?.[row.roll_id];
        if (rm) { hctx.save(); hctx.font = fontP('bold 12px system-ui'); hctx.textAlign = 'center'; hctx.fillStyle = rm.sym === '◆' ? rawP('#C62828') : rm.sym === '◇' ? inkP('#5B6470') : inkP('#1C1F24'); hctx.fillText(rm.sym, HW - COUNT_W - (rowMarks ? 18 : 6), y1); hctx.restore(); }
        hctx.fillStyle = inkP('#5B6470');
        if (two) {
          hctx.font = fontP('9px system-ui');
          hctx.fillText(row.start ? row.start.slice(5, 16).replace('-', '/').replace('T', ' ') : '–', 0, top + 20);
        }
        hctx.font = fontP('10px system-ui');
        hctx.textAlign = 'right';
        hctx.fillText(String(row.n_valid) + (row.n_ng ? `+${row.n_ng}` : ''), HW - 2, y1);
      }
      if (head.current) { head.current.dataset.fit = fits ? '1' : '0'; if (rowMarks) head.current.dataset.marks = String(order.filter((r) => rowMarks[m.rows[r].roll_id] === 'hit').length); if (repMarks) head.current.dataset.rep = order.map((r) => repMarks[m.rows[r].roll_id]?.sym ?? '-').join(''); }
      if (ky < 10) {
        for (let d = d0; d <= d1; d++) {
          if (!selSet.has(m.rows[order[d]].roll_id)) continue;
          hctx.fillStyle = rawP('#1F5FBF');
          hctx.fillRect(0, (d - vy) * ky, HW, Math.max(1, ky));
        }
      }
    }
    // roll means (right)
    const mctx = setup(means.current, 110, H);
    if (mctx && m.kind === 'grade') {
      // PLAN H7: the roll's final-grade distribution (A…E stacked) and its C-or-worse share (B-or-worse with H14's B)
      const cut = currentCut();
      for (let d = d0; d <= d1; d++) {
        const gd = m.rows[order[d]].grade_dist;
        if (!gd || !gd.n) continue;
        const bh = Math.min(12, Math.max(1, ky - 2));
        const y = (d - vy) * ky + (Math.min(ky, ROW_PX) - bh) / 2;
        let x = 0;
        GRADES.forEach((g) => {
          const w = (gd.counts[g] / gd.n) * 62;
          mctx.fillStyle = GRADE_COLORS[g];
          mctx.fillRect(x, y, w, bh);
          x += w;
        });
        if (ky >= (paintR.current ? 14 : 10)) { // (a 2판 window: its 12 px text needs 14 px rows — 3-나 의 짧은 줄)
          mctx.fillStyle = inkP('#5B6470');
          mctx.font = fontP('10px system-ui');
          mctx.textAlign = 'left';
          mctx.fillText(`${cut}≤${fmt(100 * (pLe(gd, cut) ?? 0), 0)}%`, 66, y + bh - 2);
        }
      }
    } else if (mctx && m.kind !== 'categorical') {
      let amax = 0;
      m.rows.forEach((r) => { if (r.mean != null) amax = Math.max(amax, Math.abs(r.mean)); });
      amax = amax || 1;
      const div = m.kind === 'diverging';
      for (let d = d0; d <= d1; d++) {
        const row = m.rows[order[d]];
        if (row.mean == null) continue;
        const bh = Math.min(12, Math.max(1, ky - 2));
        const y = (d - vy) * ky + (Math.min(ky, ROW_PX) - bh) / 2;
        mctx.fillStyle = colorOf(scale, row.mean);
        if (div) {
          const len = (Math.abs(row.mean) / amax) * 30;
          mctx.fillRect(row.mean < 0 ? 34 - len : 34, y, len, bh);
          mctx.fillStyle = inkP('#D9DCE1');
          mctx.fillRect(34, y - 1, 1, bh + 2);
        } else {
          mctx.fillRect(0, y, (Math.abs(row.mean) / amax) * 62, bh);
        }
        if (ky >= (paintR.current ? 14 : 10)) { // (a 2판 window: its 12 px text needs 14 px rows — 3-나 의 짧은 줄)
          mctx.fillStyle = inkP('#5B6470');
          mctx.font = fontP('10px system-ui');
          mctx.textAlign = div ? 'right' : 'left';
          mctx.fillText(fmt(row.mean, 1), div ? 108 : (Math.abs(row.mean) / amax) * 62 + 4, y + bh - 2);
        }
      }
    } else if (mctx) {
      // categorical: shape-type composition of the roll
      for (let d = d0; d <= d1; d++) {
        const row = m.rows[order[d]];
        const tot = Object.values(row.label_counts).reduce((a, b) => a + b, 0) || 1;
        const bh = Math.min(12, Math.max(1, ky - 2));
        const y = (d - vy) * ky + (Math.min(ky, ROW_PX) - bh) / 2;
        let x = 0;
        Object.entries(row.label_counts).forEach(([k, n]) => {
          mctx.fillStyle = shapeCss(k);
          mctx.fillRect(x, y, (n / tot) * 100, bh);
          x += (n / tot) * 100;
        });
      }
    }
    // column-mean profile (top)
    const pctx = setup(prof.current, W, PROFILE_H);
    if (pctx) {
      pctx.strokeStyle = inkP('#D9DCE1');
      pctx.beginPath(); pctx.moveTo(0, PROFILE_H - 6.5); pctx.lineTo(W, PROFILE_H - 6.5); pctx.stroke();
      const pts = m.profile.filter((p) => p.mean != null);
      if (pts.length) {
        let lo = Infinity, hi = -Infinity;
        pts.forEach((p) => { lo = Math.min(lo, p.lo ?? p.mean!); hi = Math.max(hi, p.hi ?? p.mean!); });
        const lines: [number, string, string][] = [];
        if (lim && m.kind === 'sequential' && !m.lower_is_worse) {
          if (lim.caution <= hi * 1.5) lines.push([lim.caution, '#B45309', `주의 ${lim.caution}`]);
          if (lim.warning <= hi * 1.5) lines.push([lim.warning, '#B91C1C', `경고 ${lim.warning}`]);
        }
        if (m.kind === 'diverging') lines.push([0, '#9AA3AF', '0']);
        lines.forEach(([v]) => { lo = Math.min(lo, v); hi = Math.max(hi, v); });
        const pad = (hi - lo) * 0.08 || 1;
        lo -= pad; hi += pad;
        const py = (v: number) => 4 + (1 - (v - lo) / (hi - lo)) * (PROFILE_H - 14);
        const cx = (p: (typeof pts)[number]) => sx((p.x0 + p.x1) / 2);
        const col = m.kind === 'diverging' ? rawP('#1F5FBF') : '#C25E00';
        pctx.fillStyle = m.kind === 'diverging' ? 'rgba(31,95,191,0.15)' : 'rgba(194,94,0,0.15)';
        pctx.beginPath();
        pts.forEach((p, k) => (k ? pctx.lineTo(cx(p), py(p.hi ?? p.mean!)) : pctx.moveTo(cx(p), py(p.hi ?? p.mean!))));
        [...pts].reverse().forEach((p) => pctx.lineTo(cx(p), py(p.lo ?? p.mean!)));
        pctx.closePath();
        pctx.fill();
        pctx.strokeStyle = col;
        pctx.lineWidth = 2;
        pctx.beginPath();
        pts.forEach((p, k) => (k ? pctx.lineTo(cx(p), py(p.mean!)) : pctx.moveTo(cx(p), py(p.mean!))));
        pctx.stroke();
        if (pts.length === 1) { pctx.fillStyle = col; pctx.beginPath(); pctx.arc(cx(pts[0]), py(pts[0].mean!), 2.5, 0, 7); pctx.fill(); }
        lines.forEach(([v, c2, text], k) => {
          pctx.save();
          pctx.strokeStyle = c2;
          pctx.setLineDash([4, 3]);
          pctx.lineWidth = 1;
          pctx.beginPath(); pctx.moveTo(0, py(v)); pctx.lineTo(W, py(v)); pctx.stroke();
          pctx.restore();
          pctx.fillStyle = c2;
          pctx.font = fontP('9px system-ui');
          pctx.textAlign = 'left';
          pctx.fillText(text, 4 + k * 52, py(v) - 3);
        });
      } else {
        pctx.fillStyle = inkP('#5B6470');
        pctx.font = fontP('11px system-ui');
        pctx.textAlign = 'center';
        pctx.fillText(m.kind === 'categorical' ? '형상 유형은 열 평균 없음 — 오른쪽 = 롤별 유형 구성' : '표시 중 롤이 3개 이상인 위치가 없음', W / 2, PROFILE_H / 2);
      }
    }
    // axis (bottom)
    const actx = setup(axis.current, W, AXIS_H);
    if (actx) {
      const span = W / kx;
      // bar mode: one label per column when they fit (6 columns → 1…6), else every 2/5/10…
      const step = m.col_mode === 'bar' ? colStep(kx) : m.col_mode === 'time' ? timeStep(span, W / 90) : niceStep(span, W / 90);
      if (axis.current) axis.current.dataset.tickStep = String(step); // (the checks: the step follows the span — S5-27 §3)
      actx.font = fontP('10px system-ui');
      actx.fillStyle = inkP('#5B6470');
      actx.textAlign = 'center';
      const first = Math.ceil(vx / step) * step;
      for (let x = first; x <= vx + span + 1e-9; x += step) {
        if (m.col_mode === 'bar' && x >= xMax) break;
        const px = m.col_mode === 'bar' ? sx(x + 0.5) : sx(x);
        if (px < (m.col_mode === 'bar' ? 4 : 18) || px > W - 10) continue;
        actx.fillText(axisLabel(m, x), px, 11);
      }
      actx.textAlign = 'left';
      actx.fillStyle = inkP('#1C1F24');
      actx.font = fontP('bold 10px system-ui');
      actx.fillText(vx < 1e-6 ? (m.col_mode === 'bar' ? '◂ bar 1 (먼저 쌓음)' : '◂ 롤 시작') : `◂ ${axisLabel(m, vx)}`, 0, 26);
      actx.textAlign = 'right';
      actx.fillStyle = inkP('#5B6470');
      actx.font = fontP('10px system-ui');
      actx.fillText(m.col_mode === 'bar' ? '위치(bar 순번) · 최근 ▸' : m.col_mode === 'norm' ? '롤 길이 비율 · 롤 끝 ▸' : m.col_mode === 'time' ? '경과 시간(롤 시작 = 0) · 최근 ▸' : '누적 층수 · 최근 ▸', Math.min(W, sx(xMax)), 26);
    }
    // minimap viewport
    const nctx = setup(mini.current, MINI_W, MINI_H);
    if (nctx && miniImg.current) {
      nctx.drawImage(miniImg.current, 0, 0, MINI_W, MINI_H);
      nctx.strokeStyle = rawP('#1F5FBF');
      nctx.lineWidth = 1.5;
      const rx = (vx / xMax) * MINI_W;
      nctx.strokeRect(Math.max(0.75, rx), (vy / Math.max(1, nRows)) * MINI_H + 0.75,
        Math.min(MINI_W, ((W / kx) / xMax) * MINI_W) - 1.5, Math.min(MINI_H, ((H / ky) / Math.max(1, nRows)) * MINI_H) - 1.5);
    }
    if (demo) {
      timings.current.push(performance.now() - t0);
      if (timings.current.length >= 120) {
        const t = [...timings.current].sort((a, b) => a - b);
        console.info(`[matrix] draw ${m.cells.uid.length} cells: avg ${(t.reduce((a, b) => a + b, 0) / t.length).toFixed(2)} ms, p95 ${t[Math.floor(t.length * 0.95)].toFixed(2)} ms, max ${t[t.length - 1].toFixed(2)} ms`);
        timings.current = [];
      }
    }
    if (main.current) { main.current.dataset.causeLines = String(causeLines); main.current.dataset.eventDots = String(eventDots); main.current.dataset.dummyMarks = String(dummyMarks); main.current.dataset.arrows = String(arrows); main.current.dataset.arrowCells = String(cellArrow ? Array.from(cellArrow).filter((x) => x !== 0).length : 0); }
  }, [m, W, H, nRows, order, byRow, colors, selSet, scale, lim, disp, xMax, demo, HW, labels, cellMode, causeOverlay, rowMarks, repMarks, selUid, idx, cellArrow]);

  // the scheduled frame always runs the latest draw (props / size may change before it fires)
  const drawRef = useRef(draw);
  drawRef.current = draw;
  const redraw = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => { frame.current = 0; drawRef.current(); });
  }, []);
  const cvEpoch = useCanvasEpoch(); // (검토 S7-163d B: drawn again after the GPU lost the canvas · the page shown again)
  useEffect(() => { redraw(); }, [cvEpoch, draw, redraw, paint]); // (걸음 12: the theme's colours changed — drawn again)

  // minimap image of the whole matrix (rebuilt when data or colours change)
  useEffect(() => {
    const img = document.createElement('canvas');
    img.width = MINI_W * 2; img.height = MINI_H * 2;
    const ctx = img.getContext('2d')!;
    ctx.fillStyle = inkP('#FFFFFF');
    ctx.fillRect(0, 0, img.width, img.height);
    const kx = img.width / xMax, ky = img.height / Math.max(1, nRows);
    const c = m.cells;
    for (let i = 0; i < c.uid.length; i++) {
      const d = disp[c.row[i]];
      if (d < 0) continue;
      ctx.fillStyle = c.flags[i] & FLAG.NG ? NG_FILL : colors[i];
      ctx.fillRect(c.x0[i] * kx, d * ky, Math.max(0.5, (c.x1[i] - c.x0[i]) * kx), Math.max(0.5, ky));
    }
    miniImg.current = img;
    redraw();
  }, [m, colors, disp, nRows, xMax, redraw]);

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(200, Math.floor(el.clientWidth))));
    ro.observe(el);
    setW(Math.max(200, Math.floor(el.clientWidth)));
    return () => ro.disconnect();
  }, []);

  // a drag selection refers to cells of one response: drop it when the data changes
  useEffect(() => { sel.current = null; setSelInfo(null); onSelect(null); }, [m]); // eslint-disable-line react-hooks/exhaustive-deps
  const fitR = useRef<() => void>(() => {}), redrawR = useRef<() => void>(() => {});
  if (api) api.current = { fit: () => fitR.current(), clearRegion: () => { sel.current = null; setSelInfo(null); onSelect(null); redrawR.current(); } };
  // (5단계 차례 3-가 걸음 6: another window's pointer — the hovered cell, drawn by the matrix itself; never this window's own)
  useEffect(() => (pointer ? pointer.sub((uid) => { if (main.current) main.current.dataset.ptr = uid ?? ''; const i = idx(uid); if (i !== hoverCell.current) { hoverCell.current = i; redraw(); } }) : undefined), [pointer, m]); // eslint-disable-line react-hooks/exhaustive-deps

  // [맞춤] = initial view: all columns of the longest roll in the width (bar cells ≤ 200 px,
  // bar 1 at the right edge, spare width left), 24 px rows from the first roll
  const fit = useCallback(() => {
    view.current = clamp({ vx: 0, vy: 0, kx: fitKx(m.col_mode, W, xFit), ky: rowPx ?? ROW_PX });
    redraw();
  }, [clamp, W, xFit, m.col_mode, redraw, rowPx]);
  useEffect(() => { fit(); }, [m.col_mode, m.equip_id, m.product, W, xFit]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { view.current = clamp(view.current); redraw(); }, [m, order, colors, selectedRolls, clamp, redraw]);
  useEffect(() => {  // S3: the bar seen on ④ brought into view (once per bar)
    const i = idx(selUid);
    if (i < 0) return;
    const v = view.current, r = disp[m.cells.row[i]];
    const inX = m.cells.x0[i] >= v.vx && m.cells.x1[i] <= v.vx + W / v.kx;
    const inY = r >= v.vy && r + 1 <= v.vy + H / v.ky;
    if (inX && inY) return;
    view.current = clamp({ ...v, vx: inX ? v.vx : (m.cells.x0[i] + m.cells.x1[i]) / 2 - W / v.kx / 2, vy: inY ? v.vy : r - H / v.ky / 2 });
    redraw();
  }, [selUid, m, disp]); // eslint-disable-line react-hooks/exhaustive-deps

  const zoom = useCallback((f: number, cx = W / 2, cy = H / 2) => {
    const v = view.current;
    const wx = v.vx + cx / v.kx, wy = v.vy + cy / v.ky;
    const n = clamp({ ...v, kx: v.kx * f, ky: v.ky * f });
    view.current = clamp({ ...n, vx: wx - cx / n.kx, vy: wy - cy / n.ky });
    redraw();
  }, [W, H, clamp, redraw]);

  // RC5 2.2 wheel: a plain wheel scrolls the page (the matrix never takes it), Shift = across the bars, the zoom key =
  // zoom; the rows move by Space / middle-button drag, the minimap or [맞춤]
  useEffect(() => {
    const els = [main.current, head.current, means.current, prof.current].filter(Boolean) as HTMLCanvasElement[];
    const onWheel = (e: WheelEvent) => {
      const v = view.current;
      const r = main.current!.getBoundingClientRect();
      if (wheelZooms(e)) {
        e.preventDefault();
        countUse('matrix.key.zoom+wheel');
        zoom(Math.exp(-e.deltaY * 0.0025), e.clientX - r.left, Math.max(0, Math.min(H, e.clientY - r.top)));
        return;
      }
      if (!e.shiftKey && Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; // the page scrolls
      e.preventDefault();
      const d = e.deltaY || e.deltaX;
      view.current = clamp({ ...v, vx: v.vx + d / v.kx });
      redraw();
    };
    els.forEach((el) => el.addEventListener('wheel', onWheel, { passive: false }));
    return () => els.forEach((el) => el.removeEventListener('wheel', onWheel));
  }, [zoom, clamp, redraw, H]);

  // hit test → cell index (or −1)
  const hit = useCallback((px: number, py: number): number => {
    const v = view.current;
    const d = Math.floor(v.vy + py / v.ky);
    if (d < 0 || d >= nRows) return -1;
    const x = v.vx + px / v.kx;
    const list = byRow[order[d]];
    let lo = 0, hi = list.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const i = list[mid];
      if (m.cells.x1[i] <= x) lo = mid + 1;
      else if (m.cells.x0[i] > x) hi = mid - 1;
      else return i;
    }
    return -1;
  }, [nRows, byRow, order, m]);

  const drag = useRef<{ x: number; y: number; moved: boolean; pan?: boolean; vx: number; vy: number } | null>(null);
  const spaceDown = useRef(false); // RC5 2.2 Space + drag = move
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === ' ') spaceDown.current = e.type === 'keydown'; };
    window.addEventListener('keydown', on); window.addEventListener('keyup', on);
    return () => { window.removeEventListener('keydown', on); window.removeEventListener('keyup', on); };
  }, []);
  const local = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  const toWorld = (px: number, py: number) => { const v = view.current; return { d: Math.floor(v.vy + py / v.ky), x: v.vx + px / v.kx }; };

  const finishSelection = (s: Sel) => {
    const cells: number[] = [];
    const rows = new Set<number>();
    for (let d = Math.max(0, s.d0); d <= Math.min(nRows - 1, s.d1); d++) {
      for (const i of byRow[order[d]]) {
        if (m.cells.x1[i] > s.xa && m.cells.x0[i] < s.xb) { cells.push(i); rows.add(d); }
      }
    }
    const out = cells.length ? { cells, rows: rows.size } : null;
    setSelInfo(out);
    onSelect(out);
  };

  const selStats = useMemo(() => {
    if (!selInfo) return null;
    const vals = selInfo.cells.filter((i) => m.cells.use[i] && m.cells.value[i] != null).map((i) => m.cells.value[i]!);
    const shapes: Record<string, number> = {};
    selInfo.cells.forEach((i) => { if (!(m.cells.flags[i] & FLAG.NG)) shapes[m.cells.shape[i]] = (shapes[m.cells.shape[i]] ?? 0) + 1; });
    return { ...meanCi(vals), n: vals.length, shapes };
  }, [selInfo, m]);

  // ---------------------------------------------------------------- minimap drag
  const miniDrag = useRef(false);
  const miniMove = (e: React.PointerEvent) => {
    const [px, py] = local(e);
    const v = view.current;
    const wx = (px / MINI_W) * xMax; // world x under the pointer (centre of the viewport)
    const wy = (py / MINI_H) * nRows;
    view.current = clamp({ ...v, vx: wx - W / v.kx / 2, vy: wy - H / v.ky / 2 });
    redraw();
  };

  const tipText = tip ? cellTip(m, tip.cell) : null;

  fitR.current = fit; redrawR.current = redraw;
  // 5단계 차례 3-가 걸음 10 (UI_02 2.2b — the grid map; a 2판 window only): while the pointer is over the matrix — ← → the
  // cell along its row · ↑ ↓ the row (the same column) — the current one moves by the frame's pick · Home the whole view ·
  // + − zoom · Esc lets the region go first (the frame's Esc after it, the next press)
  const overR = useRef(false);
  const keyR = useRef<(e: KeyboardEvent) => void>(() => {});
  keyR.current = (e) => {
    if (!inFrame || !(keysActive ?? overR.current) || e.defaultPrevented || blocked?.() || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? '')) return;
    const k = e.key;
    if (k === 'Escape' && sel.current) { e.preventDefault(); sel.current = null; setSelInfo(null); onSelect(null); redraw(); return; }
    if (k === 'Home') { e.preventDefault(); fit(); return; }
    if (k === '+' || k === '=') { e.preventDefault(); zoom(1.4); return; }
    if (k === '-') { e.preventDefault(); zoom(1 / 1.4); return; }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(k) || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const cur = idx(selUid);
    const rowAt = (i: number) => order.indexOf(m.cells.row[i]);
    const along = (d: number) => Array.from(byRow[order[d]] ?? []).sort((a, b) => m.cells.x0[a] - m.cells.x0[b]);
    if (cur < 0) { const first = along(0)[0]; if (first != null) onCell(first); return; }
    const d = rowAt(cur);
    if (k === 'ArrowLeft' || k === 'ArrowRight') { const r = along(d), j = r.indexOf(cur) + (k === 'ArrowRight' ? 1 : -1); if (r[j] != null) onCell(r[j]); return; }
    const d2 = d + (k === 'ArrowDown' ? 1 : -1);
    const x = (m.cells.x0[cur] + m.cells.x1[cur]) / 2;
    if (d2 < 0 || d2 >= order.length) { onEdge?.(k === 'ArrowDown' ? 1 : -1, x); return; }
    const r2 = along(d2);
    const at = r2.find((i) => m.cells.x0[i] <= x && x < m.cells.x1[i]) ?? r2[r2.length - 1];
    if (at != null) onCell(at);
  };
  useEffect(() => {
    if (!inFrame) return undefined;
    const h = (e: KeyboardEvent) => keyR.current(e);
    window.addEventListener('keydown', h, true); // (before the frame's — Esc lets the region go first)
    return () => window.removeEventListener('keydown', h, true);
  }, [inFrame]);
  return (
    <div className="mx" onPointerEnter={() => { overR.current = true; }} onPointerMove={() => { overR.current = true; }} onPointerDown={() => { overR.current = true; }} onPointerLeave={() => { overR.current = false; }}>
      {m.cells.shape.length > 0 && m.cells.shape.every((x) => x === 'unusable') && <div className="small" data-testid="mx-nousable" style={{ padding: '4px 8px', color: 'var(--status-warn)' }}>
        {w('baro.mx.noUsable', { n: m.cells.shape.length, max: Math.max(0, ...m.cells.n_layers.map((x) => Number(x) || 0)) }, '쓸 수 있는 bar 없음')}</div>}{/* (검토 S8-13b §2-2: not grey cells with no word) */}
      <div className="mx-grid" style={{ gridTemplateColumns: `${HW}px minmax(0, 1fr) 110px` }}>
        <div className="mx-headcols"><span>{w('baro.mx.headRoll', {}, '롤 코드 · 시작')}</span><span>bar</span></div>
        <div ref={wrap} style={{ minWidth: 0 }}>
          {!compact && <><div className="mx-proflab">
            {narrow ? <span title={w('baro.mx.left', {}, '')}>{w('baro.mx.leftShort', {}, '')}</span> : <span>{w('baro.mx.left', {}, '← bar 1 · 롤 시작 (외경, 먼저 쌓음)')}</span>}
            {narrow
              ? <span className="mx-proftitle" data-narrow="1" title={`${m.kind === 'categorical' ? w('baro.mx.profShape', {}, '') : w('baro.mx.prof', { n: m.n_rolls }, '')}${m.col_mode === 'cum' && m.axis.bin ? ` · ${w('baro.mx.bin', { n: m.axis.bin.toLocaleString() }, '')}` : ''}`}>{m.kind === 'categorical' ? w('baro.mx.profShape', {}, '') : w('baro.mx.profShort', {}, '')}</span>
              : m.axis.profile_off ? <span className="mx-proftitle" data-testid="mx-prof-off">{w('baro.mx.profOff', { why: m.axis.profile_off }, `열 평균 없음 — ${m.axis.profile_off}`)}</span>
              : <span className="mx-proftitle">{m.kind === 'categorical' ? w('baro.mx.profShape', {}, '롤별 형상 유형') : w('baro.mx.prof', { n: m.n_rolls }, `열 평균 ± 95% CI (표시 중 롤 ${m.n_rolls}개, n<3 생략)`)}{m.col_mode === 'cum' && m.axis.bin ? ` · ${w('baro.mx.bin', { n: m.axis.bin.toLocaleString() }, `${m.axis.bin.toLocaleString()}층 구간`)}` : ''}</span>}
            {narrow ? <span title={w('baro.mx.right', {}, '')}>{w('baro.mx.rightShort', {}, '')}</span> : <span>{w('baro.mx.right', {}, '롤 끝 (내경, 최근) →')}</span>}
          </div>
          <canvas ref={prof} className="mx-canvas" /></>}
        </div>
        {compact || narrow ? <div /> : <div className="mx-mini">
          <span>{wn('baro.mx.mini', { n: m.n_rolls }, <>미니맵 · 전체 {m.n_rolls}롤</>)}</span>
          <canvas ref={mini} className="mx-canvas mx-minimap"
            onPointerDown={(e) => { miniDrag.current = true; e.currentTarget.setPointerCapture(e.pointerId); miniMove(e); }}
            onPointerMove={(e) => miniDrag.current && miniMove(e)}
            onPointerUp={() => { miniDrag.current = false; }} />
        </div>}

        <div style={{ position: 'relative' }}>
          <canvas ref={head} className="mx-canvas" style={{ cursor: 'pointer' }} data-testid="mx-head" onMouseLeave={onTip ? () => onTip(null, 0, 0) : undefined}
            onContextMenu={onContext ? (e) => { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); const d = Math.floor(view.current.vy + (e.clientY - r.top) / view.current.ky); onContext(d >= 0 && d < nRows ? { row: order[d] } : {}, e.clientX, e.clientY); } : undefined}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const d = Math.floor(view.current.vy + (e.clientY - r.top) / view.current.ky);
              if (d >= 0 && d < nRows) onRowHeader(order[d], { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey });
            }}
            onMouseMove={(e) => {  // the full name in the tooltip (the code only on low rows)
              const r = e.currentTarget.getBoundingClientRect();
              const d = Math.floor(view.current.vy + (e.clientY - r.top) / view.current.ky);
              const row = d >= 0 && d < nRows ? m.rows[order[d]] : null;
              const words = row ? w('baro.mx.rowTip', { roll: row.roll_id, at: row.start?.slice(0, 16).replace('T', ' ') ?? '–', n: `${row.n_valid}${row.n_ng ? ` + NG ${row.n_ng}` : ''}` }, `${row.roll_id} · 시작 ${row.start?.slice(0, 16).replace('T', ' ') ?? '–'} · bar ${row.n_valid}${row.n_ng ? ` + NG ${row.n_ng}` : ''}`) : '';
              const nt = row?.no_time ? ` · ${w('baro.mx.noTime', { n: row.no_time }, `시각 없는 bar ${row.no_time}개 (경과 시간에 놓지 않음)`)}` : ''; // (S5-27 §3)
              const rt = row && repMarks?.[row.roll_id] ? [repMarks[row.roll_id].tip] : []; // (rc6 걸음 4: why ★ ◆ ◇)
              if (onTip) onTip(words ? [words + nt, ...rt] : null, e.clientX, e.clientY); else e.currentTarget.title = [words + nt, ...rt].join('\n');
            }} />
          <div className="mx-headdrag" role="separator" aria-orientation="vertical" aria-label={w('baro.mx.headW', {}, '롤 머리글 폭')} title={w('baro.mx.headWTip', {}, '끌어서 머리글 폭 조절')}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              const x0 = e.clientX, w0 = HW;
              const mv = (ev: PointerEvent) => setHW(Math.min(HEAD_MAX, Math.max(minHead(), w0 + ev.clientX - x0)));
              const up = (ev: PointerEvent) => {
                const w = Math.min(HEAD_MAX, Math.max(minHead(), w0 + ev.clientX - x0));
                store('mxHeadW', String(w));
                window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
              };
              window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
            }} />
        </div>
        <div style={{ position: 'relative', minWidth: 0 }}>
          <canvas ref={main} className="mx-canvas" data-testid="mx-main" data-sel={selUid && m.cells.uid.includes(selUid) ? selUid : undefined} style={{ cursor: editMode ? 'copy' : 'crosshair', touchAction: 'none' }}
            onPointerDown={(e) => {
              const [x, y] = local(e);
              const pan = e.button === 1 || spaceDown.current; // RC5 2.2 Space / middle-button drag = move (rows and bars)
              if (e.button === 1) e.preventDefault();
              drag.current = { x, y, moved: false, pan, vx: view.current.vx, vy: view.current.vy };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const [x, y] = local(e);
              const dr = drag.current;
              if (dr?.pan) {
                const v = view.current;
                view.current = clamp({ ...v, vx: dr.vx - (x - dr.x) / v.kx, vy: dr.vy - (y - dr.y) / v.ky });
                dr.moved = true; setTip(null); redraw();
                return;
              }
              if (dr) {
                if (Math.hypot(x - dr.x, y - dr.y) > 4) dr.moved = true;
                if (dr.moved) {
                  const a = toWorld(dr.x, dr.y), b = toWorld(x, y);
                  sel.current = { d0: Math.min(a.d, b.d), d1: Math.max(a.d, b.d), xa: Math.min(a.x, b.x), xb: Math.max(a.x, b.x) };
                  setTip(null);
                  redraw();
                  return;
                }
              }
              const i = hit(x, y);
              if (i !== hoverCell.current) { hoverCell.current = i; redraw(); pointer?.set(i >= 0 ? m.cells.uid[i] : null); }
              setTip(i >= 0 ? { x, y, cell: i } : null);
              onTip?.(i >= 0 ? cellTip(m, i) : null, e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              const dr = drag.current;
              drag.current = null;
              if (!dr || dr.pan) return;
              if (onContext && e.button === 2) return; // (a 2판 window: the right button is the quick menu's)
              if (dr.moved && sel.current) { finishSelection(sel.current); return; }
              const [x, y] = local(e);
              const i = hit(x, y);
              if (i >= 0) onCell(i, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey });
            }}
            onContextMenu={onContext ? (e) => { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); const i = hit(e.clientX - r.left, e.clientY - r.top); onContext(i >= 0 ? { cell: i } : {}, e.clientX, e.clientY); } : undefined}
            onPointerLeave={() => { hoverCell.current = -1; setTip(null); redraw(); pointer?.set(null); onTip?.(null, 0, 0); }}
            onDoubleClick={onDouble ? (e) => { const r = e.currentTarget.getBoundingClientRect(); const i = hit(e.clientX - r.left, e.clientY - r.top); if (i >= 0) onDouble(i); } : undefined} />
          {tipText && tip && !onTip && (
            <div className="mx-tip" style={{ left: Math.min(tip.x + 14, W - 280), top: tip.y + 16 }}>
              <TipWho eq={m.equip_id} product={m.product} />
              {tipText.map((l, k) => <div key={k} className={k === 0 ? 'b' : l.startsWith('·') ? 'muted' : ''}>{l}</div>)}
            </div>
          )}
        </div>
        <canvas ref={means} className="mx-canvas" />

        <div />
        <canvas ref={axis} className="mx-canvas" data-testid="mx-axis"
          onContextMenu={onContext ? (e) => { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); const wx = view.current.vx + (e.clientX - r.left) / view.current.kx;
            onContext({ cells: order.flatMap((row) => Array.from(byRow[row]).filter((i) => m.cells.x0[i] <= wx && wx < m.cells.x1[i])) }, e.clientX, e.clientY); } : undefined} />
        <div className="small muted" style={{ fontSize: 10, lineHeight: 1.2 }}>{m.kind === 'categorical' ? w('baro.mx.meansShape', {}, '롤 구성') : m.kind === 'grade' ? <>{w('baro.mx.meansGrade', {}, '롤 등급 분포')}<br />{w('baro.mx.meansGradeC', {}, 'C 이하')}</> : <>{w('baro.mx.meansMean', {}, '롤 평균')}<br />{m.unit}</>}</div>
      </div>
      <div className="row small" style={{ minHeight: 28 }}>
        {!inFrame && <div className="row" style={{ gap: 6 }}>
          <button type="button" className="btn sm" aria-label="축소" onClick={() => zoom(1 / 1.4)}>−</button>
          <button type="button" className="btn sm" aria-label="확대" onClick={() => zoom(1.4)}>+</button>
          <button type="button" className="btn sm" onClick={fit}>맞춤</button>
        </div>}
        {selInfo && selStats ? (
          <>
            <span className="chip">{wn('baro.mx.region', { n: selInfo.cells.length, r: selInfo.rows }, <>선택 {selInfo.cells.length}셀 · 롤 {selInfo.rows}개</>)}</span>
            {m.kind !== 'categorical' && <span className="chip">{wn('baro.mx.regionMean', { v: fmt(selStats.mean, 2), u: m.unit, lo: fmt(selStats.lo, 2), hi: fmt(selStats.hi, 2), n: selStats.n }, <>평균 {fmt(selStats.mean, 2)} {m.unit} (95% CI {fmt(selStats.lo, 2)}…{fmt(selStats.hi, 2)}, n={selStats.n})</>)}</span>}
            <span className="muted">{Object.entries(selStats.shapes).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${w(`baro.shape.${k}`, {}, SHAPE_KO[k] ?? k)} ${n}`).join(' · ')}</span>
            {!inFrame && <button type="button" className="btn sm" onClick={() => {
              const s = sel.current;
              if (!s) return;
              const kx = W / Math.max(1e-9, s.xb - s.xa), ky = H / Math.max(1, s.d1 - s.d0 + 1);
              view.current = clamp({ kx, ky, vx: s.xa, vy: s.d0 });
              redraw();
            }}>선택 영역 확대</button>}
            {!inFrame && <button type="button" className="btn sm" onClick={() => { sel.current = null; setSelInfo(null); onSelect(null); redraw(); }}>선택 해제</button>}
          </>
        ) : inFrame ? null : (
          <span className="muted" data-testid="mx-hint">휠 = 페이지 · Shift+휠 = 가로 이동 · {keyName()}+휠 = 확대 · Space+끌기·휠 버튼 끌기 = 이동 · 끌기 = 영역 선택 · {editMode ? '셀 클릭 = 이 bar 에서 새 롤 시작 · 행 머리글 클릭 = 위 롤과 병합' : '셀 클릭 → ④ Bar 뷰 · 행 머리글 클릭 = 롤 선택(최대 5개)'}</span>
        )}
      </div>
    </div>
  );
}



