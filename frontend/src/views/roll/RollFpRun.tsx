// ③ 롤 FP 연속 차트 (PLAN roll 2장, R1 ~ R13): the FP of every camera × axis of the chosen rolls, their bars joined end to
// end in stacking order (one column per layer) — the way the company reads a roll. One canvas per chart, the charts
// stacked on a shared axis (bar names and ticks at the top); bar separators, ⏸ pauses, NG bars faint (or hidden),
// the raw values thin grey (min / max when thinned), the moving average per bar and parity (odd red, even blue —
// the parity view shared with ④), each bar's Datum dashed with its ± SD band, a per-bar slope row under each chart.
// RC5 2: the controls are every chart's (useChartNav, the tool row ChartTools): a plain wheel scrolls the page, the
// zoom key + wheel zooms (over a chart's label: its values), Shift + wheel pans; a drag does the chosen tool [이동 |
// 확대·축소 | 구간 선택 | Bar 보기]; a click selects the point (the state line: [Bar 보기에서 열기]), a double click opens
// it in ④; a chosen span shows in the state line [Bar 보기에서 열기 | 이 구간 이어 보기 | 해제]; ← → a bar; Home the
// whole run; Esc lets go. The handle under the charts sets the height; 2열 (≥ 1600 px) = X left, Y right; the summary
// rows: slope · Datum (against the run's median) · spread.
// The numbers: GET /equipments/{eq}/fp-run (only these rolls are read).
import { ink, theme } from '../../lib/theme';
import { usePaint } from '../../lib/chartPaint';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, currentDataset, type FpRun, type FpRunBar, type FpRunCams, type FpRunSeries, type RollTrend, type RtCell, type RtOutlier } from '../../api';
import { BarAxisHead } from '../../components/BarAxisHead';
import { ChartHint, ChartTools, MarkChoice, XlsxButton } from '../../components/ChartTools';
import { CorrNote } from '../bar/FpWindow';
import { LoadState } from '../../components/LoadState';
import { useAsync } from '../../hooks';
import { barHref, fmt, rollCode } from '../../lib/format';
import { GRADE_COLORS } from '../../lib/grade';
import type { FprunPlace } from '../../lib/fprunWindow';
import { interaction, keyName, type Tool } from '../../lib/interaction';
import { Lko, Ltip } from '../../lib/labels';
import { type DragShown, lastPointer, useChartNav } from '../../lib/useChartNav';
import { AXIS_L, AXIS_R, makeAxis } from '../../lib/barAxis';
import { useRollAxis } from '../../lib/useRollAxis';
import { useWinOpt, useWinOptOr } from '../../lib/winOpt';
import { drawPauseMarks, lateLine, lateOf, type LateLayer } from '../../lib/axisMarks';
import { useWinView } from '../../lib/winView';
import { useWinData } from '../../lib/winData';
import { fitOpts } from '../../lib/valueFit';
import { gridLines } from '../../lib/gridLines';
import { columnValues, fitRow, maValue, type Parity, visibleValues } from '../../lib/visibleValues';
import { canvasScale, fitCanvas } from '../../lib/canvasSize';
import { fpGuides, turnedSource, type Guides } from '../../lib/fpGuides';
import { CAMS as TURN_CAMS, degsOf, degsSig, turnRun, turnedCams, type TurnedSeries } from '../../lib/turnRun';
import { TurnBar, TurnHead } from './TurnBar';
import type { SelSpan } from '../../lib/link';
import { useLinkPointer, useWinLink } from '../../lib/winLink';
import { shownLayer } from '../../lib/layerName';
import { NONE_COLOR, PLAYHEAD, WARNING_RED } from '../../lib/palette';
import { levelColor, marginWords } from '../../lib/effect';
import { setRowHeight, useRowHeight } from '../../lib/rowHeight';
import { condText } from '../../lib/rollTrend';
import { useWinRt } from '../../lib/winRt';
import type { AnimSpan } from '../../lib/animLink';
import { DiagLine } from '../../components/DiagLine';
import { ChartWindow } from '../../components/ChartWindow';
import { OverlayView } from './OverlayView';
import { useUI } from '../../store';
import { downloadUrl } from '../../lib/download';
import { PositionLine } from '../../components/PositionLine';
import { useCanvasEpoch } from '../../lib/canvasKeep';

type Value = 'actual' | 'raw' | 'rel';
const ODD = '#C2410C', EVEN = '#1F5FBF';
const HEIGHTS: [string, number][] = [['낮게', 80], ['보통', 140], ['높게', 220]];
const stitchLabel = (s: string) => (s.startsWith('e') ? `끝 ${s.slice(1)}층` : s.endsWith('%') ? s.replace('-', '~').replace('%', ' %') : `${s.replace('-', '~')}층`);
const HEAD = 34; // the bar names / ticks band above the first chart
const BAND_H = 8; // R14 the layer grade colour band under the names
const COMP_H = 70; // R14 a layer component row
const ROW_H = 18; // R10: one per-bar summary row (slope · Datum · spread)
const SUM_ROWS = 3;
const SUM_H = ROW_H * SUM_ROWS;
const SUM_NAMES = ['기울기', 'Datum', '흔들림']; // the per-bar summary rows, in their order
const SUM_KEYS = ['slope', 'datum', 'jitter'];
/** Step 13 (ARCH_05 6.11): a word on screen — a 2판 window says it from its term (`w` of the window's link); the old frame
 *  says the old words (`old`). */
type Wf = (key: string, slots: Record<string, string | number>, old: string) => string;
const parW = (w: Wf, odd: boolean) => (odd ? w('baro.fprun.par.odd', {}, '홀') : w('baro.fprun.par.even', {}, '짝'));
// U-133 (review S5-5 §3): a layer number a 2판 window shows is the machine's — internal + the bar's dummy layers (lib/layerName);
// the old frame: the internal number as it was
const lyr = <T extends number | null | undefined>(hosted: boolean, k: T, b?: { dummy?: number } | null): T => (k == null || !hosted ? k : shownLayer(k, b?.dummy ?? 0) as T);
const stitchW = (w: Wf, s: string) => (s.startsWith('e') ? w('baro.fprun.stitch.end', { n: s.slice(1) }, stitchLabel(s))
  : s.endsWith('%') ? w('baro.fprun.stitch.pct', { a: s.slice(0, -1).split('-')[0], b: s.slice(0, -1).split('-')[1] }, stitchLabel(s))
  : w('baro.fprun.stitch.layers', { a: s.split('-')[0], b: s.split('-')[1] }, stitchLabel(s)));
const MIN_BARS = 0.2; // the narrowest zoom (bars, on the common axis)
/** A 2판 window: the analysis condition comes with the diagnosis (step 7) — off until then, with this reason (U-46). */

interface Sel { a: number; b: number; la?: number; lb?: number } // columns [a, b); la · lb: the end layers when given (a thinned column holds several — RC7 B30)
const p2 = (n: number) => String(n).padStart(2, '0');
const localStamp = (t: Date) => `${t.getFullYear()}-${p2(t.getMonth() + 1)}-${p2(t.getDate())} ${p2(t.getHours())}:${p2(t.getMinutes())}:${p2(t.getSeconds())}`;
const NO_AXES: Record<string, [number, number]> = {};
const HANDOFF = 'r2r.fprun.handoff';

function storeNum(k: string, d: number): number { try { const v = Number(localStorage.getItem(k)); return Number.isFinite(v) && v > 0 ? v : d; } catch { return d; } }

/** Reports the frame bits after a render (a child, so its hook runs on every render of the chart's body). */
function FrameReport({ bits, k, onFrame }: { bits: FrameBits; k: string; onFrame?: (f: FrameBits) => void }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { onFrame?.(bits); }, [k]);
  return null;
}

/** A tool the window's own frame draws instead of the chart's inner rows (3-5 · review S3-34 — the mock-up first). */
/** What a 2판 window's frame shows for the chart (stage 4 step 11): the head's conclusion · the tool row's notes (the
 *  state line's chips as words — their buttons are the window's commands and its quick menu). */
export type FrameNote = { id: string; text: string; short?: { name: string; text?: string } };
export type FrameBits = { line: string | null; notes: FrameNote[] };
/** A hover text: the browser's `title` in the old frame, the frame's tooltip in a 2판 window (step 11 · review S4-48 —
 *  the frame draws no browser title, U-81). */

/** 7-나 걸음 4 (§3-3 R4): a phenomenon's place on a roll, as the cause answer has it (bars 1 ~ n · ridges at cumulative layers · the
 *  whole roll) — an orange band along each row's foot, its words in the tooltip. Given by the 2판 window; the old frame: none. */
export type PhSpan = { roll: string; ph: string; bars?: [number, number]; ridge?: number[]; whole?: boolean; text: string };
type PhMark = { a: number; e: number; text: string };
/** The spans in this chart's columns (a bar's layers spread over its columns i0 … i1). */
function phColumns(spans: PhSpan[] | undefined, bars: FpRunBar[]): PhMark[] {
  if (!spans?.length) return [];
  const out: PhMark[] = [];
  for (const sp of spans) {
    const own = bars.filter((b) => b.roll_id === sp.roll || b.uid.split('|')[2] === sp.roll);
    if (!own.length) continue;
    if (sp.whole) { out.push({ a: own[0].i0, e: own[own.length - 1].i1, text: sp.text }); continue; }
    if (sp.bars) {
      const pos = (b: FpRunBar) => Number((b.label.match(/(\d+)/) ?? [])[1] ?? NaN); // (the bar's number in its roll — 'Bar 12')
      const inn = own.filter((b) => pos(b) >= sp.bars![0] && pos(b) <= sp.bars![1]);
      if (inn.length) out.push({ a: inn[0].i0, e: inn[inn.length - 1].i1, text: sp.text });
      continue;
    }
    if (sp.ridge) {
      let cum = 0;
      const starts = own.map((b) => { const c0 = cum; cum += b.n_layers; return c0; });
      for (const rx of sp.ridge) {
        const k = own.findIndex((b, i) => rx >= starts[i] && rx < starts[i] + b.n_layers);
        if (k < 0) continue;
        const b = own[k], c = b.i0 + ((rx - starts[k]) / Math.max(1, b.n_layers)) * Math.max(0, b.i1 - b.i0);
        out.push({ a: c, e: c, text: sp.text });
      }
    }
  }
  return out;
}

const FOLLOW_MS = 250; // (하얘짐 A: the page turns while playing at most four times a second)

export function RollFpRun({ eq, product, rolls, selUid, onBar, focus, onToDatum, here = 'dock', onlyCam, chrome = 'own', onFrame, phSpans }: {
  phSpans?: PhSpan[];
  /** 'own' = as it is (the old frame); 'frame' = the inner control rows are hidden and their tools go to onFrame. */
  chrome?: 'own' | 'frame'; onFrame?: (f: FrameBits) => void;
  eq: string; product: string | null; rolls: string[]; selUid?: string | null; onBar?: (uid: string) => void; // R11 the matrix's outline
  focus?: { uid: string; nonce: number } | null; onToDatum?: () => void; // D-2: from / to the Datum trend tab
  here?: FprunPlace; // RC5 2.6 where this chart is shown (the analysis tab · a floating window · the separate window)
  onlyCam?: string | null; // RC7 5-3: opened from ④'s 3D corner — that camera's X · Y rows first (the [카메라] choice can widen it)
}) {
  const V = useWinView(); // (step 4 — UI_05 2.1 · 2.2: the 49 through one view; the whole store is no longer subscribed — 2.3)
  const Vr = useRef(V); Vr.current = V; // (handlers and effects read the view at that moment — what useUI.getState() gave)
  const split2 = V.paritySplit && V.parity === 'all'; // RC6 7-0 두 칸
  const maBy = V.parity === 'all' ? 'layers' : 'parity'; // RC6 4.3 · 5: 홀수층 view, the window counts odd layers (C18)
  const L = useWinLink(); // (step 6 — ARCH_05 6.9 ④: every channel through one adapter; the old frame's are the old modules)
  const Lr = useRef(L); Lr.current = L;
  const [value, setValueOwn] = useWinOpt<Value>('roll', 'fprun.value', 'actual');
  const setValue = (v: Value) => { setValueOwn(v); Lr.current.anim?.value(v); Lr.current.choose({ value: v }); }; // (RC6 R5-1 ②: the animation window follows; RC8 U-27: ④ opens in the same kind)
  const valueRef = useRef(value); valueRef.current = value;
  useEffect(() => {  // U-27: back from ④ (or another view) — the value kind looked at, when it is one this chart has
    const v = Lr.current.getSelection().value;
    if ((v === 'raw' || v === 'actual' || v === 'rel') && v !== valueRef.current) setValueOwn(v);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const off = (Lr.current.anim?.onChoice ?? (() => () => {}))((m) => { if (m.t === 'value') setValueOwn(m.v); else if (m.t === 'hello') Lr.current.anim?.value(valueRef.current); }); Lr.current.anim?.hello(); return off; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [ng, setNg] = useWinOpt('roll', 'fprun.ng', true);
  const [stitch, setStitch] = useWinOpt<string | null>('roll', 'fprun.stitch', null);
  const [maOwn, setMaState] = useState(() => storeNum('r2r.roll.fp.ma', 31)); // R5: apart from ④'s setting
  const setMaOwn = (n: number) => { setMaState(n); try { localStorage.setItem('r2r.roll.fp.ma', String(n)); } catch { /* not kept */ } };
  const [ma, setMaKept] = useWinOptOr('fprun.ma', [maOwn, setMaOwn]); // (step 4: the kind's option in the 2판 frame)
  const setMa = (n: number) => setMaKept(Math.max(5, Math.min(101, n | 1)));
  const [heightKept, setHeightKept] = useWinOptOr('lineRowH', [useRowHeight(), (h: number) => setRowHeight(h)]); // (RC8 U-10: the line charts' one row height — the app's option in the 2판 frame)
  const [dragH, setDragH] = useState<number | null>(null); // (2판 frame: a drag of the handle shows here, kept on release)
  const height = dragH ?? heightKept;
  const setHeight = (h: number, keep = true) => { if (!V.hosted) { setRowHeight(h, keep); return; } if (keep) { setDragH(null); setHeightKept(h); } else setDragH(h); };
  const [common, setCommon] = useWinOpt('roll', 'fprun.common2', interaction().equal_scale);
  // U-141 ② (review S6-12a): the value axis' grid — on / off · its step in µm (0 = 자동: 1 · 2 · 5 steps, 4 ~ 6 lines a row) · the old
  // frame off at first (its picture as it was) · a 2판 window's options (on · 자동)
  const [grid, setGrid] = useWinOpt('roll', 'fprun.grid', false);
  const [gridStep, setGridStep] = useWinOpt('roll', 'fprun.gridStep', 0); // R3 / RC6 4.5: one µm scale for every chart — off at first (each row its own fit, D5)
  const [summary, setSummary] = useWinOpt('roll', 'fprun.summary', true); // R10
  const [shown, setShown] = useWinOpt<string[] | null>('roll', 'fprun.shown', null); // chart keys "FP1x" (null = all)
  const zoom = V.zoom; // RC5 4: the bars shown (common axis units), shared with the other tabs (2판: the sync group's view)
  const setZoom = V.setZoom;
  const [tool, setTool] = useWinOpt<Tool>('roll', 'fprun.tool3', interaction().default_tool); // (rc6: a new key — rc5 kept 'pan')
  const [maOn, setMaOn] = useWinOpt('roll', 'fprun.maOn', true); // RC5 #6 the moving average drawn
  const [datumOn, setDatumOn] = useWinOpt('roll', 'fprun.datumOn', true);
  const [autoFit, setAutoFit] = useWinOpt('roll', 'fprun.autoFit', interaction().auto_value_fit);
  // RC6 4.6: the rows whose value axis was made by hand (수동) and that axis — the only value axes kept with the view;
  // an 자동 row is fitted again whenever it opens (an old axis never comes back over a fit)
  // a hand-made axis belongs to where it was made — dataset · equipment · model · value kind · stitching (prerelease RB2: it
  // followed the row name to another equipment or value kind and left the row empty); back there, it is there again
  const vctx = `${V.dataset ?? currentDataset() ?? ''}|${eq}|${product ?? ''}|${value}|${stitch ?? ''}`;
  const [vaxesBy, setVaxesBy] = useWinOpt<Record<string, Record<string, [number, number]>>>('roll', 'fprun.vaxesBy', {});
  const vaxes = vaxesBy[vctx] ?? NO_AXES;
  const vctxRef = useRef(vctx); vctxRef.current = vctx;
  const byRef = useRef(vaxesBy); byRef.current = vaxesBy;
  const setVaxes = (n: Record<string, [number, number]>) => {
    const next = { ...byRef.current }; if (Object.keys(n).length) next[vctxRef.current] = n; else delete next[vctxRef.current];
    const keys = Object.keys(next);
    const kept = keys.length > 30 ? Object.fromEntries(keys.slice(-30).map((k) => [k, next[k]])) : next; // (a few places kept)
    byRef.current = kept; setVaxesBy(kept);
  };
  const vref = useRef(vaxes);
  vref.current = vaxes;
  const setManualOf = (k: string) => (dm: [number, number] | null) => { const n = { ...vref.current }; if (dm) n[k] = dm; else delete n[k]; vref.current = n; setVaxes(n); };
  // U-141 ① (review S6-12a — the field's request): with 같은 눈금, a row's value zoom changes the window's common scale (every
  // row's width = span × k — the zoomed row about the value pointed at), a row's pan moves that row's centre only; kept with the
  // hand-made axes of this place (the keys '__k' · '__s|row' — [값 맞춤] clears them with the rest)
  const commonK = vaxes.__k?.[0] ?? 1;
  const commonZoomOf = (k: string) => (f: number, shift: number) => {
    const n = { ...vref.current }, k0 = n.__k?.[0] ?? 1; n.__k = [Math.max(0.02, Math.min(50, k0 * f)), 0]; n[`__s|${k}`] = [shift, 0]; vref.current = n; setVaxes(n);
  };
  // (review S6-14 §2 ②: 같은 눈금 turned off → its scale and the rows' shifts go — on again = the first common scale)
  const commonWas = useRef(common);
  useEffect(() => {
    if (commonWas.current && !common) { const n = Object.fromEntries(Object.entries(vref.current).filter(([k]) => k !== '__k' && !k.startsWith('__s|'))); if (Object.keys(n).length !== Object.keys(vref.current).length) { vref.current = n; setVaxes(n); } }
    commonWas.current = common;
  }, [common]); // eslint-disable-line react-hooks/exhaustive-deps
  const commonPanOf = (k: string) => (du: number) => { const n = { ...vref.current }; n[`__s|${k}`] = [(n[`__s|${k}`]?.[0] ?? 0) + du, 0]; vref.current = n; setVaxes(n); };
  const [fit, setFit] = useState(0); // [값 맞춤]: a bump sets every chart's value zoom back to its values
  const [twoCol, setTwoCol] = useWinOpt('roll', 'fprun.two', false);
  const [band, setBand] = useWinOpt('roll', 'fprun.band', true); // R14 the layer grade colour band
  const [lim, setLim] = useWinOpt('roll', 'fprun.lim', false); // R14 each bar's grade limits around its Datum
  const [xMode, setXMode] = useWinOpt<'join' | 'time'>('roll', 'fprun.xmode', 'join'); // R14 joined | real time (stops = gaps)
  const [comps, setComps] = useWinOpt('roll', 'fprun.comps', false); // R14 the layer components on the same axis
  const [camOn, setCamOn] = useWinOpt('roll', 'fprun.camsegs', false); // rc4 each camera's own segments and events
  const [rowsKind, setRowsKind] = useWinOpt<'cams' | 'modes'>('roll', 'fprun.rows', 'cams');
  const [overlayOn, setOverlayOn] = useWinOpt<boolean>('roll', 'fprun.overlay', false); // RC6 7-1 겹쳐 보기 // RC6 4-2 [카메라별 | 모드별]
  const [partKind, setPartKind] = useWinOpt<'all' | 'repeat' | 'flow'>('roll', 'fprun.part', 'all'); // RC6 4-2 [전체 | 반복 | 흐름]
  const [dummyQ] = useWinOpt<string | null>('roll', 'fprun.dummy', null); // U-136: a 2판 window's 더미 층 보임 (the old frame: none)
  const [pauseOn] = useWinOpt<boolean>('roll', 'fprun.pauses', false); // U-130: the layer axis' pause marks (a 2판 window's option · the old frame: none)
  const [stackT] = useAsync(() => (pauseOn && rolls.length ? api.stacktime(eq, { dataset: V.dataset, product, rolls }) : Promise.resolve(null)), [pauseOn, eq, product, rolls.join(','), V.dataset]);
  const late = useMemo(() => lateOf(stackT?.bars), [stackT]);
  const [rtShow, setRtShow] = useWinOpt<Record<string, boolean>>('roll', 'fprun.rt', { band: true, reset: false, out: true }); // RC6 4-2 the analyzer's rows
  const [sel, setSel] = useState<Sel | null>(null);
  const [point, setPoint] = useState<{ col: number; cam: string; layer?: number; bar?: number } | null>(null); // (layer: the exact one chosen elsewhere — a thinned column holds two; bar: its bar — a thinned column can begin in the bar before, RC7 B24)
  const [copied, setCopied] = useState<string | null>(null); // RC6 3 값 복사: a short note on the state line
  const [rangeEdit, setRangeEdit] = useState<{ key: string; name: string; x: number; y: number } | null>(null); // 범위 직접 입력… // a click: the chosen point (the state line)
  const box = useRef<HTMLDivElement | null>(null);
  const { axis, box: axisBox } = useRollAxis(eq, product, rolls); // RC5 4 the common bar axis (every analysis tab)
  const axisRef = useRef(axis);
  axisRef.current = axis;
  const boxRef = useCallback((el: HTMLDivElement | null) => { box.current = el; axisBox(el); }, [axisBox]);
  const W = axis?.plotW ?? 900;
  // the whole run first (thinned to the width), a zoomed window again at full detail
  const partQ = partKind === 'flow' && value === 'rel' ? 'all' : partKind; // (the Datum-relative value has no start values: no flow)
  const hostData = useWinData(); // (step 7: a 2판 window gives the big answer — its store asked it)
  const [fullOwn, fullErrOwn, , fullRetryOwn] = useAsync(() => (rolls.length && !hostData ? api.fpRun(eq, { dataset: V.dataset, product, rolls, value, ng, layers: stitch, ma, ma_by: maBy, max_points: W * 2, limits: lim, rows: rowsKind, part: partQ, dummy: dummyQ }) : Promise.resolve(null)),
    [eq, product, rolls.join(','), value, ng, stitch, ma, maBy, W, lim, rowsKind, partQ, dummyQ, !!hostData]);
  const full = hostData ? ((hostData.full?.data ?? null) as FpRun | null) : fullOwn;
  const fullErr = hostData ? hostData.full?.err ?? null : fullErrOwn;
  const fullRetry = hostData ? hostData.full?.retry ?? (() => {}) : fullRetryOwn;
  const rtOn = !!(rtShow.band || rtShow.reset || rtShow.out);
  // step 9: what the window's commands that need the drawing do here (the same as the chart's own buttons)
  useEffect(() => { Lr.current.handle({ 'fprun.full': () => setZoom(null), 'fprun.valueFit': () => { setVaxes({}); setFit((n) => n + 1); },
    // (U-176 ⑤ · RC8 부품 대조 fprun-range-row: rc8's row menu '범위 입력' as the window's command — the row under the last pointer, else the first shown)
    'fprun.range': () => { const pt = lastPointer; const el = pt ? document.elementFromPoint(pt.x, pt.y)?.closest('[data-testid=fprun-chart]') : null; const k = el?.getAttribute('data-key');
      const c = charts.find((x) => x.axis !== 'm' && keyOf(x) === k) ?? charts.find((x) => x.axis !== 'm'); if (!c) return;
      const r = (el ?? box.current)?.getBoundingClientRect(); setRangeEdit({ key: keyOf(c), name: rowName(c), x: (r?.left ?? 200) + 200, y: (r?.top ?? 200) + 40 }); },
    ...(sel ? { 'fprun.onlySel': () => { RTr.current.set({ only: selBars().map((i) => d!.bars[i].uid), drop: [] }); setSel(null); } } : {}),
    // (rc5 #6 · S9f 7: the span chip's buttons as the window's commands — each the chip's own action, as it is)
    ...(sel && selBar && selBar[0] === selBar[1] ? { 'fprun.spanStitch': () => { setStitch(`${ends(sel)[0]}-${ends(sel)[1]}`); setZoom(null); setSel(null); } } : {}),
    ...(sel ? { 'fprun.spanZoom': () => { zoomToCols(sel.a, sel.b); }, 'span.zoom': () => { zoomToCols(sel.a, sel.b); } } : {}), // (R-3: the span chosen — here or elsewhere)
    ...(sel ? { 'fprun.spanFit': () => { fitSpan(sel.a, sel.b); },
      'fprun.spanCause': () => { RTr.current.set({ only: selBars().map((i) => d!.bars[i].uid), drop: [] }); setSel(null); toCause(); } } : {}),
    ...(sel && Lr.current.anim ? { 'fprun.spanPlay': () => { Lr.current.anim?.open(animCtx(), animSpan(sel)); } } : {}),
    ...(sel && Lr.current.exportXlsx && d ? { 'fprun.spanXlsx': () => { Lr.current.exportXlsx!(api.fpRunXlsxUrl(eq, { dataset: V.dataset, product, rolls, value, ng, layers: stitch, ma, parity: V.parity, x0: sel.a, x1: sel.b }), 'fp-run.xlsx'); } } : {}),
    ...(Lr.current.hosted && d ? { 'export.img': () => { exportPng(box.current, eq, paintR.current.pc('chart-paper', ink('#fff'))); } } : {}), // (U-109: the picture as seen — the chart's canvases, not the window's head)
    ...(Lr.current.exportXlsx && d ? { 'export.xlsx': () => { Lr.current.exportXlsx!(api.fpRunXlsxUrl(eq, { dataset: V.dataset, product, rolls, value, ng, layers: stitch, ma, parity: V.parity }), 'fp-run.xlsx'); } } : {}) }); }); // (S4-50: the span's bars only · 12-나: the xlsx — the same file as the old [xlsx])
  const RT = useWinRt(eq, product, rolls); // (step 7: the analysis condition and its reads through the window — the old frame's shared ones without a host)
  const RTr = useRef(RT); RTr.current = RT;
  const paint = usePaint(); const paintR = useRef(paint); paintR.current = paint; // (S4-25: the picture on the theme's paper)
  const { d: rt, cond: rtc, outliers: rtOut, diag, diagErr, diagRetry } = RT; // (RC6 4-3: under the shared analysis condition · 4-5 the diagnosis line)
  // the common axis' bars ↔ this run's columns (a bar left out here — NG hidden — has no columns)
  const colOfU = (u: number, bars: FpRun['bars']): number | null => {
    if (!axis || !bars.length) return null;
    const n = axis.bars.length, i = Math.max(0, Math.min(n - 1, Math.floor(u))), f = Math.max(0, Math.min(1, u - i));
    const at = new Map(bars.map((b) => [b.uid, b]));
    for (let k = i; k < n; k++) { const b = at.get(axis.bars[k].uid); if (b) { const s0 = b.d0 ?? b.i0; return Math.round(k === i ? s0 + f * (b.i1 - s0) : s0); } } // (U-136: a bar's slot holds its dummies first)
    for (let k = i - 1; k >= 0; k--) { const b = at.get(axis.bars[k].uid); if (b) return b.i1; }
    return null;
  };
  // RC6 R5-1 ① (user, 11/17 · ANIMATION 4.1 · 7.3): while playing, a zoomed chart keeps the play line in the middle and
  // slides like a video editor — about five screen widths are fetched once (playWin) and the view moves inside them; the
  // next ones are asked for only near their end (a request every couple of seconds at most). Faster than two screen
  // widths a second: pages are turned instead.
  const [playWin, setPlayWin] = useState<[number, number] | null>(null);
  const fz = playWin ?? zoom;
  const win = fz && full ? [colOfU(fz[0], full.bars), colOfU(fz[1], full.bars)] : null;
  // RC8 묶음 D (현장 C2: moving a zoomed chart took 4 ~ 5 s): the screens on each side are fetched ahead once the view's
  // own values are in (one request for three widths, the same step), so a move within them asks nothing; a view not yet
  // covered shows the whole run's thinned values at once instead of the old window's (the sharp ones follow).
  const aheadKey = [eq, product, rolls.join(','), value, ng, stitch, ma, maBy, W, full?.x, lim, rowsKind, partQ].join('|');
  const [ahead, setAhead] = useState<{ key: string; d: FpRun } | null>(null);
  const aheadOk = !playWin && ahead?.key === aheadKey; // (검토 S8-8 R-4: on the time axis too — it was off there, so every move asked the server) // (and of this zoom's step: a zoom in asks again)
  const covers = (r: FpRun | null | undefined, a: number | null | undefined, b: number | null | undefined) => !!r && a != null && b != null && r.window[0] <= a && r.window[1] >= b;
  const [part] = useAsync(() => (win && win[0] != null && win[1] != null && win[1] > win[0] && full ? (aheadOk && covers(ahead.d, win[0], win[1]) && ahead.d.window[1] - ahead.d.window[0] <= 3.5 * (win[1] - win[0]) ? Promise.resolve(ahead.d) : api.fpRun(eq, { dataset: V.dataset, product, rolls, value, ng, layers: stitch, ma, ma_by: maBy, max_points: W * 2 * (playWin && zoom ? Math.max(1, Math.round((playWin[1] - playWin[0]) / Math.max(1e-6, zoom[1] - zoom[0]))) : 1), x0: win[0], x1: win[1], limits: lim, rows: rowsKind, part: partQ })) : Promise.resolve(null)),
    [eq, product, rolls.join(','), value, ng, stitch, ma, maBy, W, win?.[0], win?.[1], full?.x, lim, rowsKind, partQ]);
  const [camData] = useAsync(() => (camOn && rolls.length ? api.fpRunCams(eq, { dataset: V.dataset, product, rolls, ng }) : Promise.resolve(null)), [eq, product, rolls.join(','), ng, camOn]);
  const partFits = !!part && (playWin != null || covers(part, win?.[0], win?.[1])); // (R-4: the time axis too — a view not yet covered draws the whole run's thinned values at once)
  const dMeasured: FpRun | null = (zoom && part && partFits) ? part : full;
  // U-202 (검토 S7-163f §1-2): the group's '돌려 보기' — the chosen cameras' X · Y rows drawn turned back in place (every value
  // the chart reads from here on is the shown one: scales · moving average · guides · export); shown only
  const turnOn = V.turn && turnedCams(V.turn).length ? V.turn : null; // (U-212: each camera its own angle)
  const turnKey = degsSig(turnOn);
  const d: FpRun | null = useMemo(() => turnRun(dMeasured, turnOn), [dMeasured, turnKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // 검토 S8-8 R-2: a turned row moves to its partner axis's height → its hand-made value axis (수동 · 🔒) is let go and the row
  // fitted again (said in one line under the head); '같은 눈금' keeps the width only, as ever
  const [turnFreed, setTurnFreed] = useState(0);
  const turnCamsWas = useRef<string>('');
  useEffect(() => {
    // (U-212: the cameras whose angle changed — 'FP1:180,FP3:90' then and now)
    const was = Object.fromEntries(turnCamsWas.current.split(',').filter(Boolean).map((x) => x.split(':'))), now = degsOf(turnOn);
    const moved = TURN_CAMS.filter((c) => String(was[c] ?? '') !== String(now[c] ?? ''));
    turnCamsWas.current = turnKey;
    if (!moved.length) return;
    const n = { ...vref.current }, gone = Object.keys(n).filter((k) => moved.some((c) => k.startsWith(`${c}x`) || k.startsWith(`${c}y`) || k.startsWith(`__s|${c}x`) || k.startsWith(`__s|${c}y`)));
    gone.forEach((k) => delete n[k]);
    setTurnFreed(gone.filter((k) => !k.startsWith('__s|')).length);
    if (gone.length) { vref.current = n; setVaxes(n); }
  }, [turnKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const ph = useMemo(() => (d ? phColumns(phSpans, d.bars) : []), [phSpans, d]); // (7-나 걸음 4 · R4)
  useEffect(() => {  // (RC8 묶음 D: fetch ahead — after the view's own values, never while playing · R-4: the time axis too)
    if (!part || !partFits || !full || !win || win[0] == null || win[1] == null || playWin) return undefined;
    const w = win[1] - win[0], a = Math.max(0, win[0] - w), b = Math.min(full.x, win[1] + w);
    if (aheadOk && ahead.d.window[1] - ahead.d.window[0] <= 3.5 * w && covers(ahead.d, Math.max(0, win[0] - w / 2), Math.min(full.x, win[1] + w / 2))) return undefined;
    let live = true;
    const k = Math.max(1, Math.round((b - a) / Math.max(1, w)));
    void api.fpRun(eq, { dataset: V.dataset, product, rolls, value, ng, layers: stitch, ma, ma_by: maBy, max_points: W * 2 * k, x0: a, x1: b, limits: lim, rows: rowsKind, part: partQ, dummy: dummyQ })
      .then((r) => { if (live) setAhead({ key: aheadKey, d: r }); }).catch(() => { /* (only ahead: the view asks again itself) */ });
    return () => { live = false; };
  }, [part, win?.[0], win?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const [x0, x1] = d ? d.window : [0, 1];
  // RC6 5-4 (ANIMATION 4.1 · 3.2): while the animation plays or is paused the rows' value axes stay as they were when it
  // started (each row fitted once on what it shows, 수동); ⏹ gives the axes back. A zoomed chart turns a page when the
  // play line leaves it (쪽 넘기기 — a scroll per frame would ask the server for every new window here)
  const animState = V.playing;
  const heldV = useRef<Record<string, [number, number]> | null>(null);
  const fitSpanRef = useRef<((a: number, b: number) => void) | null>(null);
  const heldZ = useRef<[number, number] | null | undefined>(undefined); // (the zoom before playing — ⏹ brings it back: 10.1 #6)
  useEffect(() => { if (Vr.current.now().playing === 'paused' && heldZ.current !== undefined) heldZ.current = zoom; }, [zoom]); // (a zoom made by hand while paused is kept by ⏹ — the flow moves it only while playing)
  const playRef = useRef<{ t: number; u: number; v: number } | null>(null);
  const cwRef = useRef(1);
  // RC6 8-2: following the line redraws the chart every frame — on a slow computer (this window's frames over 22 ms for
  // half a second, CPU 4× measured 110 ~ 135 ms) it turns pages instead until the playback stops (latched: no flip-flop)
  const lastFollow = useRef(0); // (하얘짐 A: when the view last followed the play)
  const slow = useRef({ ema: 0, since: 0, latched: false });
  useEffect(() => {
    if (animState !== 'playing') { if (animState === 'stopped') slow.current = { ema: 0, since: 0, latched: false }; return; }
    let raf = 0, last = 0;
    const tick = (t: number) => {
      const sl = slow.current;
      if (last) { sl.ema = sl.ema ? 0.85 * sl.ema + 0.15 * (t - last) : t - last; if (sl.ema > 22) { if (!sl.since) sl.since = t; else if (t - sl.since > 500) sl.latched = true; } else sl.since = 0; }
      last = t; raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animState]);
  useEffect(() => { if (animState === 'stopped') { setPlayWin(null); playRef.current = null; } }, [animState]);
  useEffect(() => {
    if (animState === 'playing' && heldV.current == null) { heldV.current = { ...vref.current }; fitSpanRef.current?.(x0, x1); heldZ.current = Vr.current.now().zoom; }
    if (animState === 'stopped' && heldV.current != null) { const h = heldV.current; heldV.current = null; vref.current = h; setVaxes(h); }
    if (animState === 'stopped' && heldZ.current !== undefined) { Vr.current.setZoom(heldZ.current); heldZ.current = undefined; }
  }, [animState]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => Lr.current.subscribePointer((p) => {
    const z = Vr.current.now().zoom;
    if (!p.play || Vr.current.now().playing !== 'playing' || !z || !axis) return;
    const k = axis.index.get(p.play.uid);
    if (k == null) return;
    const b = full?.bars.find((x) => x.uid === p.play!.uid);
    const u = k + (b && b.l0 != null ? Math.max(0, Math.min(1, (p.play.layer - b.l0) / Math.max(1, b.i1 - b.i0))) : 0);
    const w = z[1] - z[0], n = axis.bars.length, now = performance.now(), prev = playRef.current;
    const v = prev && now > prev.t ? 0.8 * prev.v + 0.2 * (Math.abs(u - prev.u) / ((now - prev.t) / 1000)) : 0; // bars a second, smoothed
    playRef.current = { t: now, u, v };
    if (v > 2 * w || slow.current.latched) {  // too fast to follow by eye, or a slow computer: turn a page when the line leaves the view
      if (u >= z[0] + 0.05 * w && u <= z[1] - 0.05 * w) return; // (the line's own place, not its bar's: a view narrower than a bar turned to the bar's start forever — prerelease RB10)
      // (하얘짐 A · 검토 S7-163d §3-3: the page turns at most four times a second — each draws every row again; the slow
      //  follow below keeps the line in the middle (rc6 #15) and moves only past a pixel)
      if (now - lastFollow.current < FOLLOW_MS) return;
      const a = Math.max(0, Math.min(n - w, u - 0.1 * w)); // (a little room before the line: its place is reckoned from the layer, the drawing from the column)
      lastFollow.current = now; Vr.current.setZoom([a, a + w]);
      return;
    }
    const a = Math.max(0, Math.min(n - w, u - w / 2));
    if ((Math.abs(a - z[0]) / w) * cwRef.current < 1) return; // (under a pixel)
    lastFollow.current = now; Vr.current.setZoom([a, a + w]);
    setPlayWin((pw) => (pw && a >= pw[0] && a + w <= pw[1] - w ? pw : [Math.max(0, a - w), Math.min(n, a + 4 * w)]));
  }), [axis, full]);
  const keyOf = (s: FpRunSeries) => `${s.cam}${s.axis}`;
  useEffect(() => { if (onlyCam && /^FP\d+$/.test(onlyCam)) setShown([`${onlyCam}x`, `${onlyCam}y`]); }, [onlyCam]); // eslint-disable-line react-hooks/exhaustive-deps
  const charts = useMemo(() => (d ? d.series.filter((s) => !shown || s.axis === 'm' || shown.includes(keyOf(s))) : []), [d, shown]); // (the mode rows: all eight)
  // U-183 B (검토 S7-94a · W-3 · W-4): one camera shown → '다른 셋의 가운데 값' (dashed) · [뒤집어 보기] (one axis, faint) — shown only
  const [othersOn] = useWinOpt('roll', 'fprun.others', false);
  const [flipRaw] = useWinOpt<'off' | 'r90' | 'r180' | 'r270' | 'x' | 'y'>('roll', 'fprun.flip', 'off'); // (U-183 W-4: 뒤집어 보기 — one axis mirrored)
  const flipAx = flipRaw === 'x' || flipRaw === 'y' ? flipRaw : 'off'; // (U-202: the turns are the group's '돌려 보기' now — drawn in place, not faint)
  // (검토 S7-169 §1: the mirror and the turn never on together — the mirror turned on lets the turn go; the turn's buttons are off while the mirror is on)
  useEffect(() => { if (flipAx !== 'off' && turnedCams(V.turn).length && V.setTurn) V.setTurn({}); }, [flipAx]); // eslint-disable-line react-hooks/exhaustive-deps
  const oneCam = useMemo(() => { const cs = [...new Set(charts.filter((c) => c.axis !== 'm').map((c) => c.cam))]; return cs.length === 1 ? cs[0] : null; }, [charts]);
  const guides = useMemo(() => {
    const out: Record<string, Guides> = {};
    if (!d || !oneCam || (!othersOn && flipAx === 'off')) return out;
    for (const c of charts) if (c.axis !== 'm' && c.cam === oneCam) out[keyOf(c)] = fpGuides(c, d.series.filter((o) => o.axis === c.axis && o.cam !== c.cam && /^FP\d+$/.test(o.cam)), d.layer_of.bar, d.layer_of.odd, flipAx, d.series.find((o) => o.cam === c.cam && o.axis === (c.axis === 'x' ? 'y' : 'x')) ?? null); // (U-196: the turn needs the camera's other axis)
    return out;
  }, [d, charts, oneCam, othersOn, flipAx]);
  const guideOf = (c: FpRunSeries) => (guides[keyOf(c)] ? { g: guides[keyOf(c)], med: othersOn, flip: flipAx !== 'off' && turnedSource(flipAx, c.axis) != null } : null);
  const wide = window.innerWidth >= 1600; // R3 2열: a wide screen (re-read whenever the chart box resizes)
  const two = twoCol && wide;
  const CW = two ? Math.floor((W + AXIS_L + AXIS_R) / 2) - AXIS_L - 4 : W; // a chart's canvas width
  cwRef.current = CW;
  const ax = useMemo(() => (axis && two ? makeAxis(axis.bars, V.axisMode, CW, zoom) : axis), [axis, two, CW, V.axisMode, zoom]);
  // R14 실제 시각: a column at its time (within its bar from the bar's start to end), stops left as gaps
  const timeOf = useMemo(() => {
    if (!d) return null;
    const bs = d.bars.map((b) => ({ i0: b.i0, i1: b.i1, a: b.t0 ? Date.parse(b.t0) : NaN, e: b.t1 ? Date.parse(b.t1) : NaN }));
    if (!bs.length || bs.some((b) => !Number.isFinite(b.a) || !Number.isFinite(b.e))) return null;
    const at = (col: number) => {
      let lo = 0, hi = bs.length - 1;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (bs[m].i0 <= col) lo = m; else hi = m - 1; }
      const b = bs[lo];
      return b.a + (b.e - b.a) * Math.max(0, Math.min(1, (col - b.i0) / Math.max(1, b.i1 - b.i0)));
    };
    const back = (t: number) => {
      const j = bs.findIndex((b) => t <= b.e);
      if (j < 0) return bs[bs.length - 1].i1;
      const b = bs[j];
      if (t < b.a) return b.i0; // in a stop: the next bar's start
      return b.i0 + ((t - b.a) / Math.max(1, b.e - b.a)) * (b.i1 - b.i0);
    };
    return { at, back };
  }, [d]);
  const timeAxis = xMode === 'time' && timeOf != null;
  // 검토 S8-8 R-4 (field 12/15 — on the time axis a sideways move was slow): the time axis shows the zoom's own columns (not the
  // answer's window — that is wider once fetched ahead); a pan there moves in time (the point pressed stays under the hand · a
  // stop is crossed at the same speed) — its time window kept while the zoom is the one it set
  const zc = zoom && full ? [colOfU(zoom[0], full.bars), colOfU(zoom[1], full.bars)] as const : null;
  const [tzoom, setTzoom] = useState<{ t: [number, number]; z: [number, number] } | null>(null);
  const tz = tzoom && zoom && tzoom.z[0] === zoom[0] && tzoom.z[1] === zoom[1] ? tzoom.t : null;
  const tv: [number, number] | null = !timeAxis ? null : tz ?? (zc && zc[0] != null && zc[1] != null ? [timeOf!.at(zc[0]), timeOf!.at(zc[1])] : [timeOf!.at(x0), timeOf!.at(x1)]);
  const tvRef = useRef(tv); tvRef.current = tv;
  const uOfCol = (col: number) => {  // a column → common axis units (its bar's slot, the column's share of the bar)
    if (!d || !ax) return 0;
    let lo = 0, hi = d.bars.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if ((d.bars[m].d0 ?? d.bars[m].i0) <= col) lo = m; else hi = m - 1; }
    const b = d.bars[lo], k = ax.index.get(b?.uid ?? ''), s0 = b?.d0 ?? b?.i0 ?? 0; // (U-136: a bar's slot holds its dummies first — [d0, i0))
    return k == null ? 0 : k + Math.max(0, Math.min(1, (col - s0) / Math.max(1, b.i1 - s0)));
  };
  const xs = useCallback((col: number) => {  // (the same function until the axis changes: the rows' fits keep across a hover)
    if (!timeAxis) return ax ? ax.x(uOfCol(col)) : ((col - x0) / Math.max(1, x1 - x0)) * CW; // RC5 4: on the common axis
    const [t0, t1] = tv!; // 실제 시각: this chart's own axis (the other tabs keep the common one) · R-4: the zoom's time window
    return ((timeOf!.at(col) - t0) / Math.max(1, t1 - t0)) * CW;
  }, [timeAxis, ax, d, x0, x1, CW, timeOf, tv?.[0], tv?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const colAt = (px: number) => {
    if (!timeAxis) { const c = ax && d ? colOfU(ax.u(px), d.bars) : null; return c ?? Math.round(x0 + (px / CW) * (x1 - x0)); }
    const [t0, t1] = tv!;
    return Math.round(timeOf!.back(t0 + (px / CW) * (t1 - t0)));
  };
  /** R-4: a pan on the time axis — the time window moved by the pixels (clamped to the run), the zoom (bar units) from it. */
  const panTime = (dPx: number) => {
    const t = tvRef.current;
    if (!t || !timeOf || !full || !d) return;
    const span = t[1] - t[0], lo = timeOf.at(0), hi = timeOf.at(full.x);
    let a = t[0] - (dPx / Math.max(1, CW)) * span;
    a = Math.max(lo, Math.min(hi - span, a));
    const n: [number, number] = [a, a + span], u0 = uOfCol(timeOf.back(n[0])), u1 = uOfCol(timeOf.back(n[1]));
    if (!(u1 > u0)) return;
    const z: [number, number] = [u0, u1];
    setTzoom({ t: n, z }); setZoom(z);
  };
  const barOf = (col: number) => (d ? d.bars.findIndex((b) => col >= b.i0 && col < b.i1) : -1);
  // (RC6 7's separate-window path from ④ — `onBarSel` — is replaced by the one selection, RC7 2-1: it put a bar chosen
  // without a layer on the bar's first layer)
  const dRef = useRef(d);
  dRef.current = d;
  // RC7 2-1 · 2-2: the one selection — a choice made in any other view or window (④ 3D · layer components · the trend
  // band, the heatmap, the animation paused, the other tabs) becomes this chart's point or span; a bar not in this chart
  // leaves what it shows (2-3). This chart's own choices are not taken back (mine).
  const mine = useRef(0);
  const pick = (c: { uid: string; layer: number | null; span: SelSpan | null } | null) => { if (c) Lr.current.choose(c); else Lr.current.clearSelection(); mine.current = Lr.current.getSelection().n; };
  const applySel = (again = false) => {  // (again: after the columns were reset — this chart's own choice too)
    const s = Lr.current.getSelection(), dd = dRef.current;
    if (!dd || (!again && s.from === Lr.current.id && s.n === mine.current)) return;
    if (!s.uid) { setSel(null); setPoint(null); return; }
    const find = (u: string) => dd.bars.find((x) => x.uid === u) ?? dd.bars.find((x) => x.uid.replace(/\|S\d+$/, '') === u.replace(/\|S\d+$/, ''));
    const b = find(s.uid);
    if (!b) return;
    const colOf = (bb: typeof b, L: number) => (bb.l0 != null ? Math.max(bb.i0, Math.min(bb.i1 - 1, bb.i0 + (L - bb.l0))) : bb.i0);
    if (s.span) {
      const A = (s.span.bars && find(s.span.bars[0])) || b, B = (s.span.bars && find(s.span.bars[1])) || b;
      const e = s.span.layers && A === B ? s.span.layers : s.span.ends && A !== B ? s.span.ends : null; // (RC7 B30: the span's own end layers)
      setSel(e ? { a: colOf(A, e[0]), b: colOf(B, e[1]) + 1, la: e[0], lb: e[1] }
        : { a: Math.min(A.i0, B.i0), b: Math.max(A.i1, B.i1), ...(A.l0 != null && B.l1 != null ? { la: A.l0, lb: B.l1 } : {}) }); // (whole bars: their first · last layer — a thinned first column began in the bar before, "Bar2 574층")
      // (RC8 묶음 B · U-7: a point inside the span comes with it — the span stays while the point moves in it)
      setPoint((p) => (s.layer != null ? { col: colOf(b, s.layer), cam: p?.cam ?? dd.series[0]?.cam ?? '', layer: s.layer, bar: dd.bars.indexOf(b) } : null));
      return;
    }
    setSel(null);
    setPoint((p) => (s.layer != null ? { col: colOf(b, s.layer), cam: p?.cam ?? dd.series[0]?.cam ?? '', layer: s.layer, bar: dd.bars.indexOf(b) } : null));
    // (RC7 4-1: a choice outside a zoomed view moves the view there, the zoom's width kept — also when the same bar is chosen
    // again, e.g. ⏮ after ⏹; not while the animation plays: the flow moves the view then)
    const z = Vr.current.now().zoom, ax = axisRef.current, k = ax?.index.get(b.uid);
    if (z && ax && k != null && Vr.current.now().playing !== 'playing' && !(k + 1 > z[0] && k < z[1])) {
      const w = z[1] - z[0], a = Math.max(0, Math.min(ax.bars.length - w, k));
      Vr.current.setZoom([a, a + w]);
    }
  };
  useEffect(() => Lr.current.subscribeSelection(() => applySel()), []);
  // RC6 5: 홀수층 / 짝수층 — the mouse, a click and a span's ends go to the nearest layer of that parity (the data's odd flag;
  // a thinned column holds both parities and stays)
  const snap = (col: number, par: string = V.parity) => {  // (par: a 두 칸 lane's parity — RC7 B32)
    if (!d || par === 'all' || d.step !== 1) return col;
    const want = par === 'odd', k = col - d.window[0], odd = d.layer_of.odd;
    if (odd[k] === want) return col;
    if (odd[k - 1] === want) return col - 1;
    return odd[k + 1] === want ? col + 1 : col;
  };
  // the columns change with the stitching · NG · rolls: a span or point in the old columns means nothing there (prerelease RB1)
  const colsKey = `${eq}|${product}|${rolls.join(',')}|${ng}|${stitch ?? ''}`;
  const colsKey0 = useRef(colsKey);
  useEffect(() => { if (colsKey0.current === colsKey) return; colsKey0.current = colsKey; setSel(null); setPoint(null); }, [colsKey]);
  // RC7 2-1: the selection made before this chart had its data (a window opened or reloaded later, new columns) — shown
  // once the data is there
  const dKey = d ? `${colsKey}|${d.bars.length}|${d.bars[0]?.uid ?? ''}` : '';
  useEffect(() => { if (dKey) applySel(true); }, [dKey]);
  // RF9: the span and point go with the chart to its separate window (a window opened by this one starts with a copy of
  // this one's session storage) — taken there once, only for the same columns
  const handOff = () => { try { sessionStorage.setItem(HANDOFF, JSON.stringify({ k: colsKey, sel, point })); } catch { /* not kept */ } };
  useEffect(() => {
    if (here !== 'detach') return;
    try {
      const v = JSON.parse(sessionStorage.getItem(HANDOFF) ?? 'null') as { k: string; sel: Sel | null; point: { col: number; cam: string } | null } | null;
      sessionStorage.removeItem(HANDOFF);
      if (v && v.k === colsKey) { if (v.sel) setSel(v.sel); if (v.point) setPoint(v.point); }
    } catch { /* none */ }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // a chosen point on a layer the new parity hides goes to the nearest shown layer, the lower one on a tie (as ④ does —
  // rc5 2.8); a span's ends too
  useEffect(() => {
    if (!d || V.parity === 'all' || d.step !== 1) return;
    const down = (col: number) => { const want = V.parity === 'odd', k = col - d.window[0], odd = d.layer_of.odd;
      return odd[k] === undefined || odd[k] === want ? col : odd[k - 1] === want ? col - 1 : col + 1; };
    setPoint((p) => (p && p.layer == null ? { ...p, col: down(p.col) } : p)); // (RC7 B33: a point holding its layer — e.g. 432 shown at the
    // last column of 이어 보기 1~20층 — keeps it; the effect below moves it to the parity. It became the column's layer, 20)
    setSel((v) => (v ? { a: down(v.a), b: down(v.b - 1) + 1 } : v));
  }, [V.parity]); // eslint-disable-line react-hooks/exhaustive-deps
  // the zoom is in common-axis units (a bar's slot), not columns: the bar at u for the zoom chip (it said Bar1~Bar1 — rc6 1-1)
  const barAtU = (u: number) => (axis?.bars.length ? axis.bars[Math.max(0, Math.min(axis.bars.length - 1, Math.floor(u)))].label : '');
  const colInfo = (col: number) => {
    if (!d) return null;
    let src = d, k = Math.floor((col - x0) / d.step);
    // a column outside the zoomed part (a span kept over a pan or a zoom out): the whole roll's columns (prerelease RB1)
    if ((k < 0 || k >= d.layer_of.layer.length) && full && src !== full) { src = full; k = Math.floor((col - full.window[0]) / full.step); }
    if (k < 0 || k >= src.layer_of.layer.length) return null;
    return { k, bar: src.layer_of.bar[k], layer: src.layer_of.layer[k], odd: src.layer_of.odd[k] };
  };
  // R3 / RC6 4.5 the µm per pixel shared by the charts ("모든 줄을 같은 눈금으로"): the widest row's shown values, each centred
  // on its own — the same shown values as each chart's value fit (4.2)
  const span = useMemo(() => {
    if (!d) return 1;
    const fo = fitOpts(), inView = (k: number) => { const x = xs(d.window[0] + k * d.step); return x >= 0 && x <= CW; };
    let m = 0;
    const pars: Parity[] = split2 ? ['odd', 'even'] : [V.parity as Parity]; // (두 칸: each lane's own values — 같은 눈금 makes the lanes' widths equal too)
    charts.forEach((s) => pars.forEach((pp) => { const v = visibleValues(s, pp, d.layer_of.odd, inView, interaction().fit_trim); if (v.n) m = Math.max(m, v.max - v.min, fo.minSpan); }));
    return m / fo.fill || 1;
  }, [charts, d, V.parity, split2, ax, zoom, CW, timeAxis]); // eslint-disable-line react-hooks/exhaustive-deps
  // RC6 7-0 (수신함 #25 · 검토 N1-1): in 전체, when the odd and the even band each take under 15 % of the axis, say so
  const farApart = useMemo(() => {
    if (!d || V.parity !== 'all' || split2 || !charts.length) return false;
    const inView = (k: number) => { const x = xs(d.window[0] + k * d.step); return x >= 0 && x <= CW; };
    return charts.slice(0, 4).some((s) => {
      const a = visibleValues(s, 'all', d.layer_of.odd, inView, false), o = visibleValues(s, 'odd', d.layer_of.odd, inView, false), e = visibleValues(s, 'even', d.layer_of.odd, inView, false);
      const all = a.max - a.min;
      return a.n > 0 && o.n > 0 && e.n > 0 && all > 0 && (o.max - o.min) / all < 0.15 && (e.max - e.min) / all < 0.15;
    });
  }, [charts, d, V.parity, split2, ax, zoom, CW, timeAxis]); // eslint-disable-line react-hooks/exhaustive-deps
  const hrefOf = (b: number, layer: number | null, range?: [number, number], cam?: string) => {
    const bar = d?.bars[b];
    if (!bar) return null;
    const q = new URLSearchParams();
    if (layer != null) q.set('layer', String(layer));
    if (range) q.set('range', `${range[0]}-${range[1]}`);
    if (cam) q.set('fp', cam); // ④ opens that camera's FP chart window
    return `${barHref(bar.uid)}${q.size ? `?${q}` : ''}`;
  };
  // RC6 7.1: in the separate window every "go to ④" is asked of the main window — this window never changes its own screen
  const detached = here === 'detach';
  const go = (h: string, chainUids: string[] | null = null) => {
    const main = Lr.current.main;
    if (!detached || !main) { if (!Lr.current.hosted) useUI.getState().set({ barChain: chainUids }); Lr.current.nav(h); return; } // (2판: the bridge — the chain is step 6's `make`)
    void main.open(h, chainUids).then((r) => { setCopied(r === 'main' ? '본 창에서 열었습니다' : '본 창이 없어 새 창으로 열었습니다'); window.setTimeout(() => setCopied(null), 2000); });
  };
  const toBar = (b: number, layer: number | null, range?: [number, number], cam?: string) => { const h = hrefOf(b, layer, range, cam); if (h) go(h); };
  const applied = useRef<number | null>(null);
  useEffect(() => { if (focus) { setStitch('1-20'); setSel(null); } }, [focus?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {  // D-2: once the 1~20층 run is there, the focused bar in view (± 2 bars)
    if (!focus || !full || stitch !== '1-20' || full.layers !== '1-20' || applied.current === focus.nonce) return; // the 1~20층 answer, not the previous one
    const i = full.bars.findIndex((b) => b.uid === focus.uid);
    if (i < 0) return;
    const k = axis?.index.get(focus.uid);
    if (k == null || !axis) return; // (the common axis not there yet: again when it is)
    applied.current = focus.nonce;
    const a = Math.max(0, k - 2), b = Math.min(axis.bars.length, k + 3);
    setZoom(b - a < axis.bars.length ? [a, b] : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.nonce, full, stitch, axis]);
  useEffect(() => { if (autoFit) setFit((n) => n + 1); }, [autoFit, zoom?.[0], zoom?.[1], stitch]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {  // R11 a bar picked in the matrix: a zoomed chart moves to it
    const k = selUid ? axis?.index.get(selUid) : undefined;
    // (only when the bar is not on the screen at all: a click inside a zoom that shows part of the bar must not move the view
    // — it lost the clicked point, rc6 1-2)
    if (!zoom || !axis || k == null || (k + 1 > zoom[0] && k < zoom[1])) return;
    const w = zoom[1] - zoom[0], a = Math.max(0, Math.min(axis.bars.length - w, k));
    setZoom([a, a + w]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selUid, axis?.bars]);
  const step = (dir: -1 | 1) => {  // ← → a bar: the zoomed window moves a bar, else the chosen point goes to the next bar
    if (!d) return;
    if (zoom && axis) {
      const w = zoom[1] - zoom[0], a = Math.max(0, Math.min(axis.bars.length - w, zoom[0] + dir));
      setZoom([a, a + w]);
      return;
    }
    const b = point ? barOf(point.col) : dir > 0 ? -1 : d.bars.length, nb = d.bars[b + dir];
    if (nb) choose(nb.i0, point?.cam ?? charts[0]?.cam ?? '');
  };
  // RC6 1 ← →: the chosen point a layer (of the parity shown); with the zoom key, a bar (as before); no point: the zoomed window
  const nudge = (dir: -1 | 1, big: boolean, times = 1) => {
    if (!d || !point) { step(dir); return; }
    const L0 = point.layer ?? colInfo(point.col)?.layer, lane: 'odd' | 'even' | undefined = split2 && L0 != null ? (L0 % 2 ? 'odd' : 'even') : undefined; // (두 칸: the lane of the point — B32)
    if (big) {  // the zoom key: the next bar at the same place in it (its last layer if shorter); the window follows when needed
      const bi = barOf(point.col), b = d.bars[bi], nb = d.bars[bi + dir];
      if (!b || !nb) return;
      const col = Math.min(nb.i1 - 1, nb.i0 + (point.col - b.i0));
      choose(snap(col, lane), point.cam, undefined, lane); // (RC7 묶음 7 B29: as a click — the parity's layer of a thinned column, every window follows)
      const k = axis?.index.get(nb.uid);
      if (zoom && k != null && !(k + 1 > zoom[0] && k < zoom[1])) step(dir);
      return;
    }
    // a layer (the next of the same parity in 홀수층 / 짝수층); a thinned chart shows a column of several layers — one column
    const by = d.step > 1 ? d.step : V.parity === 'all' && !lane ? 1 : 2;
    const col = Math.max(0, Math.min(d.x - 1, point.col + dir * by * times));
    choose(snap(col, lane), point.cam, undefined, lane);
  };
  // review S4-23 (나) · UI_02 B-20: ↑ ↓ — the chosen layer ± n within its bar (the exact layer; the column that holds it)
  const layerStep = (n: number) => {
    if (!d || !point) return;
    const ci = colInfo(point.col); if (!ci) return;
    const bi = ci.bar, b = d.bars[bi]; if (!b) return;
    const L0 = point.layer ?? ci.layer;
    // (the bar's columns through colInfo — the data is windowed and thinned: a column's layer is not layer_of[col])
    let best = -1, bestD = Infinity, lo = Infinity, hi = -Infinity;
    const cols: [number, number][] = [];
    for (let k = b.i0; k < b.i1; k++) { const c = colInfo(k); if (!c || c.bar !== bi) continue; cols.push([k, c.layer]); lo = Math.min(lo, c.layer); hi = Math.max(hi, c.layer); }
    const target = Math.max(b.l0 ?? lo, Math.min(b.l1 ?? hi, L0 + n));
    for (const [k, l] of cols) { const dd = Math.abs(l - target); if (dd < bestD) { bestD = dd; best = k; } }
    if (best < 0) return;
    choose(best, point.cam, { bar: bi, layer: target });
    setPoint((p) => (p ? { ...p, layer: target, bar: bi } : p)); // (choose keeps no layer when it is the column's own — here it is the one asked for)
  };
  // review S4-23 (나) · UI_02 B-19: Shift + ← → — the span one step wider or narrower, from the point (its far end moves)
  const spanStep = (dir: -1 | 1) => {
    if (!d) return;
    const by = d.step > 1 ? d.step : V.parity === 'all' ? 1 : 2;
    const anchor = point?.col ?? sel?.a;
    if (anchor == null) return;
    const far = sel ? (sel.b - 1 === anchor ? sel.a : sel.b - 1) : anchor;
    const end = Math.max(0, Math.min(d.x - 1, far + dir * by));
    const s2 = { a: snap(Math.min(anchor, end)), b: snap(Math.max(anchor, end)) + 1 };
    setSel(s2); followSpan(s2);
  };
  // RC7 묶음 7 B11: 홀수층 / 짝수층 with a thinned column (several layers a column) — the column's layer of that parity
  // (snap only moves whole columns at one layer a column)
  const layerOf = (ci: { bar: number; layer: number; odd: boolean }, par: string = V.parity) => {
    if (par === 'all' || !d || d.step <= 1 || ci.odd === (par === 'odd')) return ci.layer;
    const b = d.bars[ci.bar];
    return b?.l1 != null && ci.layer + 1 > b.l1 ? ci.layer - 1 : ci.layer + 1;
  };
  const choose = (col: number, cam: string, exact?: { bar: number; layer: number }, lane?: 'odd' | 'even') => {  // a click: that point chosen, its bar outlined in the matrix
    // RC8 묶음 B (U-7 · RC8_REVIEW 4.1): while a span is chosen the point lives inside it — a click outside chooses nothing
    // (nor draws a mark), a click inside moves the point and the span stays
    if (sel && (col < sel.a || col >= sel.b)) return;
    // (exact: a thinned dot clicked — the bar · layer of that min / max, RC7 B18)
    const ci0 = colInfo(col), ci = ci0 && exact ? { ...ci0, bar: exact.bar, layer: exact.layer } : ci0;
    const u = ci ? d?.bars[ci.bar]?.uid : undefined, L = ci ? (exact ? exact.layer : layerOf(ci, lane)) : null;
    setPoint({ col, cam, ...(ci && L !== ci.layer ? { layer: L! } : {}), ...(ci ? { bar: ci.bar } : {}) });
    if (u && ci) pick({ uid: u, layer: L, span: sel ? spanOf(sel) : null }); // (RC7 2-1: the one selection — every view and window follows)
    if (u && ci) Lr.current.anim?.point(u, L!); // (RC6 5-4: an animation not playing goes there)
    if (u) onBar?.(u);
    if (u && ci && detached) Lr.current.main?.follow({ uid: u, layer: L, range: null }); // RC6 7: ④ (if open) follows
  };
  const openSpan = (a: number, b: number) => {  // [Bar 보기] drag / the state line's button: the first bar, its layers as the range
    const bA = barOf(a), bB = barOf(Math.max(a, b - 1)), [l0, l1] = ends(sel && sel.a === a && sel.b === b ? sel : { a, b }); // (B30)
    toBar(bA, l0 != null && l1 != null ? Math.round((l0 + l1) / 2) : null, l0 != null && l1 != null && bA === bB ? [l0, l1] : undefined);
  };
  const openAt = (col: number, cam?: string) => { const ci = colInfo(col); const mine = point?.col === col; if (ci) toBar(mine && point.bar != null ? point.bar : ci.bar, mine && point.layer != null ? point.layer : layerOf(ci), undefined, cam); };
  // RC7 묶음 7 B23 (무작위 101): 홀수층 / 짝수층 chosen while the point is a layer of the other parity — the point moves to
  // the neighbouring layer of the shown parity (one below; one above at the bar's first layer) and that is the selection
  // everywhere (the animation moved by itself before, ③ and the separate window kept the hidden layer)
  useEffect(() => {
    if (!point || !d || V.parity === 'all') return;
    const ci = colInfo(point.col);
    if (!ci) return;
    const L = point.layer ?? ci.layer;
    if ((L % 2 === 1) === (V.parity === 'odd')) return;
    const b = d.bars[point.bar ?? ci.bar];
    const nL = b?.l0 != null && L - 1 < b.l0 ? L + 1 : L - 1;
    setPoint({ ...point, layer: nL });
    if (b?.uid) pick({ uid: b.uid, layer: nL, span: null });
  }, [V.parity]); // eslint-disable-line react-hooks/exhaustive-deps
  const bundle = (k: 'all' | 'x' | 'y' | 'corner' | 'none') => {
    if (!d) return;
    const corner = new Set(d.series.map((s) => s.cam).filter((c, i, a) => a.indexOf(c) === i).slice(0, 4));
    setShown(k === 'all' ? null : k === 'none' ? [] : d.series.filter((s) => (k === 'x' ? s.axis === 'x' : k === 'y' ? s.axis === 'y' : corner.has(s.cam))).map(keyOf));
  };
  const selBar0 = sel ? [barOf(sel.a), barOf(Math.max(sel.a, sel.b - 1))] : null;
  const selBar = selBar0 && selBar0[0] >= 0 && selBar0[1] >= 0 ? selBar0 : null; // (a span off every bar is no span — RB1)
  const selBars = () => (selBar && selBar[0] >= 0 && selBar[1] >= 0 ? Array.from({ length: selBar[1] - selBar[0] + 1 }, (_, i) => selBar[0] + i) : []); // (RC6 4-3)
  const layerOfCol = (c: number) => colInfo(c)?.layer ?? null;
  // a span's end on a column without a layer (a missing layer, an NG gap): the nearest layer inward (RB1 "Bar2 null층")
  const layerNear = (c: number, dir: 1 | -1) => { for (let i = 0; i < 64; i++) { const l = layerOfCol(c + i * dir); if (l != null) return l; } return null; };
  // RC7 묶음 7 B30: a span's end layer — in 홀수층 / 짝수층 the layer of that parity (inward, within the bar), as a click (B11);
  // a span given by another window keeps its own ends (each window's columns differ — they labelled the same span differently)
  const endLayer = (c: number, dir: 1 | -1) => {
    const L = layerNear(c, dir);
    if (L == null || !d || V.parity === 'all' || (L % 2 === 1) === (V.parity === 'odd')) return L;
    const b = d.bars[barOf(c)], n = L + dir;
    return b?.l0 != null && b.l1 != null && (n < b.l0 || n > b.l1) ? L - dir : n;
  };
  const ends = (v: Sel): [number | null, number | null] => [v.la ?? endLayer(v.a, 1), v.lb ?? endLayer(v.b - 1, -1)];
  if (!rolls.length) return <div className="empty small">③ 매트릭스에서 롤을 고르세요 (행 머리글 클릭)</div>;
  if (!d && hostData) return null; // (the frame says the waiting — CellSay)
  if (!d) return <LoadState err={fullErr} onRetry={fullRetry} label="롤 FP 연속 차트를 불러오는 중…" compact />; // (an error said, with [다시 시도] — it spun "계산 중" forever in a separate window, prerelease RB4)
  if (!d.bars.length) return ( // (RC7 묶음 7 S-G3: rolls with no bar here — a renamed or hand-typed roll — said, not an empty chart)
    <div className="empty small" data-testid="fprun-empty">{d.hidden_ng > 0
      ? <>고른 롤의 bar 가 모두 NG 라 숨겨져 있습니다 <button type="button" className="btn sm" data-testid="fprun-empty-ng" onClick={() => setNg(true)}>NG {d.hidden_ng}개 보이기</button></>
      : d.no_cams ? <span data-testid="fprun-empty-nocams">고른 롤의 bar {d.no_cams} 개 모두 셈한 층 값이 없음 — 쓸 수 있는 bar 가 아님(층 수 모자람 · 켠 카메라 모자람 따위 · 롤 매트릭스의 칸 설명)</span>
      : <>고른 롤({rolls.join(', ') || '없음'})에 이 설비 · 제품 모델의 bar 가 없습니다 — ③ 롤 보기에서 롤을 고르세요</>}</div>);
  const showMenu = (
    <>
      <MarkChoice />
      <label className="row" style={{ gap: 4 }} title={Ltip('moving_avg')}><input type="checkbox" data-testid="fprun-ma-on" checked={maOn} onChange={(e) => setMaOn(e.target.checked)} /> {Lko('moving_avg')}
        <input type="number" className="input sm" style={{ width: 52 }} min={5} max={101} step={2} value={ma} data-testid="fprun-ma" disabled={!maOn} onChange={(e) => setMa(Number(e.target.value))} />층</label>
      <label className="row" style={{ gap: 4 }} title={Ltip('datum_line')}><input type="checkbox" data-testid="fprun-datum-on" checked={datumOn} onChange={(e) => setDatumOn(e.target.checked)} /> {Lko('datum_line')}</label>
      <label className="row" style={{ gap: 4 }}><input type="checkbox" data-testid="fprun-grid" checked={grid} onChange={(e) => setGrid(e.target.checked)} /> {L.w('baro.fprun.grid', {}, 'Y 격자')}
        <input type="number" className="input sm" style={{ width: 60 }} min={0} step={0.5} value={gridStep} data-testid="fprun-grid-step" disabled={!grid} title={L.w('baro.fprun.gridStepTip', {}, '격자 간격 µm — 0 이면 자동')} onChange={(e) => setGridStep(Math.max(0, Number(e.target.value) || 0))} />µm</label>
      <label className="row" style={{ gap: 4 }} title={Ltip('limit_lines')}><input type="checkbox" data-testid="fprun-lim" checked={lim} onChange={(e) => setLim(e.target.checked)} /> {Lko('limit_lines')}·허용 띠</label>
      <label className="row" style={{ gap: 4 }} title={Ltip('grade_band')}><input type="checkbox" data-testid="fprun-band" checked={band} onChange={(e) => setBand(e.target.checked)} /> {Lko('grade_band')}</label>
      <label className="row" style={{ gap: 4 }} title={Ltip('events_segs')}><input type="checkbox" data-testid="fprun-camsegs" checked={camOn} onChange={(e) => setCamOn(e.target.checked)} /> {Lko('events_segs')}</label>
      <label className="row" style={{ gap: 4 }} title={Ltip('bar_summary_rows')}><input type="checkbox" data-testid="fprun-summary" checked={summary} onChange={(e) => setSummary(e.target.checked)} /> {Lko('bar_summary_rows')}</label>
      <label className="row" style={{ gap: 4 }} title={Ltip('auto_value_fit')}><input type="checkbox" data-testid="fprun-autofit" checked={autoFit} onChange={(e) => setAutoFit(e.target.checked)} /> {Lko('auto_value_fit')}</label>
      <hr />
      <label className="row" style={{ gap: 4 }} title={Ltip('equal_scale')}><input type="checkbox" data-testid="fprun-equal" checked={common} onChange={(e) => setCommon(e.target.checked)} /> {Lko('equal_scale')}</label>
      <label className="row" style={{ gap: 4 }} title="한 줄의 값 축 최소·최대를 숫자로 (그 줄은 수동) — 값 축의 오른쪽 클릭 메뉴와 같음">값 축 범위 직접 입력
        <select className="select sm" data-testid="fprun-range-row" value="" onChange={(e) => { const c = charts.find((x) => keyOf(x) === e.target.value); const r = document.querySelector("[data-testid=fprun]")?.getBoundingClientRect();
          if (c) setRangeEdit({ key: keyOf(c), name: rowName(c), x: (r?.left ?? 200) + 200, y: (r?.top ?? 200) + 40 }); }}>
          <option value="">줄…</option>{charts.map((c) => <option key={keyOf(c)} value={keyOf(c)}>{rowName(c)}</option>)}
        </select></label>
      <label className="row" style={{ gap: 4 }} title="같은 가로축에 층 성분: 이동 MD · CD, 간격, 회전 (µm)"><input type="checkbox" data-testid="fprun-comps" checked={comps} onChange={(e) => setComps(e.target.checked)} /> 층 성분 줄</label>
      <hr />
      <span className="row" style={{ gap: 4 }} title={Ltip('rt_out_mode')}>{Lko('rt_out_mode')} <span className="seg" role="group" aria-label={Lko('rt_out_mode')}>
        {([['in', '포함'], ['out', '제외'], ['only', '이상만']] as const).map(([k, l]) => (
          <button key={k} type="button" className={rtc.out === k ? 'on' : ''} data-testid={`fprun-rt-outmode-${k}`} onClick={() => RTr.current.set({ out: k })}>{l}</button>))}</span></span>
      {([['band', '유형 띠', 'bar 마다 하는 것: 자람(가장 큰 모드 — 색이 진할수록 설계 마진을 많이 씀: 작음 · 큼 · 등급 한 칸 — 경계 %p 는 롤 경향 범례) · 이상 bar · 없음 — 롤 경향 분석기'], ['reset', '되돌아감 줄', 'bar 경계마다: 앞 bar 에서 자란 만큼 다음 bar 가 처음으로 돌아갔나 (0 ~ 100 %)'],
        ['out', '이상 bar 줄', '주변 추세에서 벗어난 bar: ▲ 시작값 · ◆ 기울기 · ● 모양 · ■ 흔들림']] as const).map(([k, l, t]) => (
        <label key={k} className="row" style={{ gap: 4 }} title={t}><input type="checkbox" data-testid={`fprun-rtshow-${k}`} checked={!!rtShow[k]} onChange={(e) => setRtShow({ ...rtShow, [k]: e.target.checked })} /> {l}</label>))}
      {wide && <label className="row" style={{ gap: 4 }} title="X 왼쪽 · Y 오른쪽, 같은 카메라가 같은 줄"><input type="checkbox" data-testid="fprun-two" checked={twoCol} onChange={(e) => setTwoCol(e.target.checked)} /> 2열</label>}
      <span className="row" style={{ gap: 4 }}>높이 <span className="seg" role="group" aria-label="높이">
        {HEIGHTS.map(([l, h]) => <button key={h} type="button" className={height === h ? 'on' : ''} onClick={() => setHeight(h)}>{l}</button>)}
      </span></span>
    </>
  );
  const pointInfo = point ? colInfo(point.col) : null;
  const pointBar = point?.bar != null ? d.bars[point.bar] ?? null : pointInfo ? d.bars[pointInfo.bar] : null;
  // RC6 7: a span chosen in the separate window → ④ shows its first bar with that bar's part as the range
  // the span as the one selection carries it (bars · end layers — RC7 B30)
  const spanOf = (v: Sel): SelSpan | null => {
    const ba = barOf(v.a), bb = barOf(Math.max(v.a, v.b - 1)), [la, lb] = ends(v), e: [number, number] | null = la != null && lb != null ? [la, lb] : null;
    return d.bars[ba] && d.bars[bb] ? { bars: [d.bars[ba].uid, d.bars[bb].uid], layers: ba === bb ? e : null, ends: ba !== bb ? e : null } : null;
  };
  // RC8 묶음 B (U-7): the span let go here is let go everywhere (the other windows, ④, the animation); the point stays
  const clearSpan = () => {
    if (!sel) return;
    setSel(null);
    Lr.current.anim?.span(null);
    const pb = point ? (point.bar != null ? d.bars[point.bar] : d.bars[colInfo(point.col)?.bar ?? -1]) : null;
    pick(pb ? { uid: pb.uid, layer: point!.layer ?? colInfo(point!.col)?.layer ?? null, span: null } : null);
  };
  const followSpan = (v: Sel) => {
    Lr.current.anim?.span(animSpan(v)); // (RC6 5-4: an animation not playing takes the span)
    { const ba = barOf(v.a), sp = spanOf(v);
      // (U-7: a point inside the new span stays, one outside goes)
      const keep = point && point.col >= v.a && point.col < v.b ? point : null;
      if (!keep) setPoint(null);
      const kb = keep ? (keep.bar != null ? d.bars[keep.bar] : d.bars[colInfo(keep.col)?.bar ?? -1]) : null;
      if (sp && d.bars[ba]) pick(kb ? { uid: kb.uid, layer: keep!.layer ?? colInfo(keep!.col)?.layer ?? null, span: sp } : { uid: d.bars[ba].uid, layer: null, span: sp }); }
    if (!detached) return;
    const ba = barOf(v.a), bb = barOf(Math.max(v.a, v.b - 1)), b = d.bars[ba];
    if (!b) return;
    const [la, e1] = ends(v), lb = ba === bb ? e1 : b.l1 ?? null;
    Lr.current.main?.follow({ uid: b.uid, layer: la, range: la != null && lb != null ? [la, lb] : null });
  };
  // ---------------------------------------------------------------- RC6 3 오른쪽 클릭 메뉴 (every item also a button)
  const zoomToCols = (a: number, b: number) => { const ua = uOfCol(a), ub = uOfCol(Math.max(a + 1, b)); if (ub > ua) setZoom([ua, ub]); };
  const zoomToBar = (bi: number) => { const k = axis?.index.get(d.bars[bi]?.uid ?? ''); if (k != null) setZoom([k, k + 1]); };
  const fitSpan = (a: number, b: number) => {  // 값 맞춤 (이 구간): every row on the span's values (those rows then 수동, 🔒)
    const n = { ...vref.current };
    charts.forEach((c) => { const r = fitRow(c, V.parity as Parity, d.layer_of.odd, (k) => { const col = x0 + k * d.step; return col >= a && col < b; }, fitOpts()); if (r) n[keyOf(c)] = r.domain; });
    vref.current = n; setVaxes(n);
  };
  fitSpanRef.current = fitSpan;
  // RC6 5-1 애니메이션: the whole roll (tool row), a span or a bar (menus, the state line's [재생])
  const animCtx = () => ({ eq, product: product ?? null, rolls, sel: selUid ?? null, dataset: currentDataset() });
  const animSpan = (v: Sel): AnimSpan | null => {
    const ba = barOf(v.a), bb = barOf(Math.max(v.a, v.b - 1)), [la, lb] = ends(v);
    return ba < 0 || bb < 0 || la == null || lb == null ? null : { from: [d.bars[ba].uid, la], to: [d.bars[bb].uid, lb] };
  };
  const tsvHead = (cs: FpRunSeries[]) => ['롤', 'bar', '층', '홀짝', '시각', ...cs.map((c) => `${c.cam} ${c.axis.toUpperCase()} ${Lko(value === 'raw' ? 'value_measured' : value === 'actual' ? 'value_corrected' : 'value_rel')} µm${(c as TurnedSeries).turned ? ` ⟳ ${(c as TurnedSeries).turned}°` : ''}`)].join('\t'); // (U-202: a turned column says so)
  const tsvRow = (r: FpRun, k: number, cs: FpRunSeries[]) => {
    const b = r.bars[r.layer_of.bar[k]], t = timeOf ? new Date(timeOf.at(r.window[0] + k * r.step)) : null;
    return [b?.roll_id ?? '', b?.label ?? '', r.layer_of.layer[k], r.layer_of.odd[k] ? '홀' : '짝', t && Number.isFinite(t.getTime()) ? localStamp(t) : '', // (the time as the screen shows it — it was UTC with a Z, 9 h off in a spreadsheet: RF2)
      ...cs.map((c) => { const v = c.v?.[k]; return v == null ? '' : String(v); })].join('\t');
  };
  const copyCols = async (a: number, b: number) => {  // 값 복사: the layer values (all shown rows, tab separated — pastes into a spreadsheet)
    const r = turnRun(await api.fpRun(eq, { dataset: V.dataset, product, rolls, value, ng, layers: stitch, ma, ma_by: maBy, max_points: 1e9, x0: a, x1: b, dummy: dummyQ }), turnOn)!; // (U-202: the shown values)
    const cs = r.series.filter((c) => !shown || shown.includes(keyOf(c)));
    const lines = [tsvHead(cs)];
    for (let k = 0; k < (cs[0]?.v?.length ?? 0); k++) if (V.parity === 'all' || (V.parity === 'odd') === r.layer_of.odd[k]) lines.push(tsvRow(r, k, cs));
    const went = await Lr.current.copy(lines.join('\n')).catch(() => false); // (step 14 · G-f: through the window — the 2판 frame copies over plain http too)
    setCopied(went ? Lr.current.w('baro.fprun.copied', { n: lines.length - 1 }, `${lines.length - 1}층 복사함`) : Lr.current.w('baro.fprun.copyFailed', {}, '복사하지 못함 (브라우저가 막음)'));
    window.setTimeout(() => setCopied(null), 2500);
  };
  const xlsxCols = (a: number, b: number) => { void downloadUrl(api.fpRunXlsxUrl(eq, { dataset: V.dataset, product, rolls, value, ng, layers: stitch, ma, parity: V.parity, x0: a, x1: b, ...(turnOn ? { turn: turnKey } : {}) }), 'fp-run.xlsx'); }; // (U-202 · U-212: the server turns those columns by the same table — 'FP1:180,FP3:90') // (7.1: never the window's address)
  const chain = (bis: number[]) => {  // Bar 보기에서 차례로 보기: the first bar, ④'s 이전 · 다음 within these bars (RC6 7)
    const uids = bis.map((i) => d.bars[i]?.uid).filter(Boolean) as string[];
    const h = hrefOf(bis[0], null); if (h) go(h, uids);
  };
  const toCause = () => go(`/cause?eq=${encodeURIComponent(eq)}&rolls=${encodeURIComponent(rolls.join(','))}${product ? `&product=${encodeURIComponent(product)}` : ''}`);
  // ① ⑥ "이 bar 를 분석에서 빼기 / 다시 넣기" (INTERACTION 3.2 — prerelease RF1)
  const barOutItem = (uid: string) => (rtc.drop.includes(uid)
    ? { key: 'rt_bar_in', group: 'analyse' as const, label: Lko('menu_rt_bar_in'), run: () => RTr.current.set({ drop: rtc.drop.filter((u) => u !== uid) }) }
    : { key: 'rt_bar_out', group: 'analyse' as const, label: Lko('menu_rt_bar_out'), run: () => RTr.current.drop([uid]) });
  const pointMenu = (col: number, cam: string, x: number, y: number) => {
    const ci = colInfo(col); if (!ci) return;
    const b = d.bars[ci.bar];
    Lr.current.menu({ uid: b?.uid ?? null, x, y, kind: 'point', name: 'fprun', head: `${b?.label ?? ''} · ${lyr(Lr.current.hosted, ci.layer, b)}층(${ci.odd ? '홀' : '짝'})`, items: [
      { key: 'open', group: 'open', label: Lko('menu_open_bar'), shortcut: '두 번 클릭', run: () => openAt(col, cam) },
      { key: 'open_tab', group: 'open', label: Lko('menu_open_tab'), run: () => { const h = hrefOf(ci.bar, ci.layer); if (h) window.open(h, '_blank'); } },
      { key: 'zoom_bar', group: 'range', label: Lko('menu_zoom_bar'), run: () => zoomToBar(ci.bar) },
      { key: 'fit', group: 'range', label: Lko('value_fit'), run: () => { setVaxes({}); vref.current = {}; setFit((n) => n + 1); } },
      { key: 'full', group: 'range', label: Lko('full_range'), shortcut: 'Home', run: () => setZoom(null) },
      ...(b ? [barOutItem(b.uid)] : []),
      { key: 'copy', group: 'export', label: Lko('menu_copy'), shortcut: `${keyName()}+C`, run: () => { void copyCols(col, col + 1); } },
      { key: 'clear', group: 'clear', label: Lko('menu_clear'), shortcut: 'Esc', run: () => { setPoint(null); setSel(null); } },
    ] });
  };
  const spanMenu = (a: number, b: number, x: number, y: number) => {
    const v: Sel = sel && sel.a === a && sel.b === b ? sel : { a, b }, ba = barOf(a), bb = barOf(Math.max(a, b - 1)), [la, lb] = ends(v);
    if (ba < 0) return;
    const one = ba === bb, bis = Array.from({ length: bb - ba + 1 }, (_, i) => ba + i);
    Lr.current.menu({ uid: d.bars[ba]?.uid ?? null, x, y, kind: one ? 'span' : 'span_bars', name: 'fprun', head: one ? `${d.bars[ba]?.label} · ${lyr(Lr.current.hosted, la, d.bars[ba])}~${lyr(Lr.current.hosted, lb, d.bars[ba])}층 (${(lb ?? 0) - (la ?? 0) + 1}층)` : `${d.bars[ba]?.label} ${lyr(Lr.current.hosted, la, d.bars[ba])}층 ~ ${d.bars[bb]?.label} ${lyr(Lr.current.hosted, lb, d.bars[bb])}층`, items: [
      ...(one ? [{ key: 'open', group: 'open' as const, label: Lko('menu_open_bar'), run: () => openSpan(a, b) }]
        : [{ key: 'open_chain', group: 'open' as const, label: `${Lko('menu_open_chain')} (${bis.length}개)`, run: () => chain(bis) }]),
      { key: 'zoom_span', group: 'range', label: Lko('menu_zoom_span'), run: () => zoomToCols(a, b) },
      { key: 'fit_span', group: 'range', label: Lko('menu_fit_span'), run: () => fitSpan(a, b) },
      ...(one ? [{ key: 'stitch', group: 'range' as const, label: Lko('menu_stitch'), run: () => { setStitch(`${la}-${lb}`); setZoom(null); setSel(null); } }] : []),
      { key: 'anim', group: 'play', label: Lko('menu_anim_span'), run: () => { Lr.current.anim?.open(animCtx(), animSpan(v)); } },
      { key: 'rt_only', group: 'analyse', label: Lko('menu_rt_only'), run: () => { RTr.current.set({ only: bis.map((i) => d.bars[i].uid), drop: [] }); setSel(null); } },
      { key: 'rt_drop', group: 'analyse', label: Lko('menu_rt_drop'), run: () => { RTr.current.drop(bis.map((i) => d.bars[i].uid)); setSel(null); } },
      { key: 'rt_cause', group: 'analyse', label: Lko('menu_rt_cause'), run: () => { RTr.current.set({ only: bis.map((i) => d.bars[i].uid), drop: [] }); setSel(null); toCause(); } }, // (INTERACTION 3.2 — prerelease RF1)
      { key: 'copy', group: 'export', label: `${Lko('menu_copy')} (이 구간)`, shortcut: `${keyName()}+C`, run: () => { void copyCols(a, b); } },
      { key: 'xlsx', group: 'export', label: Lko('menu_xlsx_span'), run: () => xlsxCols(a, b) },
      { key: 'clear', group: 'clear', label: Lko('menu_clear'), shortcut: 'Esc', run: () => clearSpan() },
    ] });
  };
  const rowMenu = (c: FpRunSeries, zone: 'value' | 'name', x: number, y: number) => {
    const k = keyOf(c), name = `${c.cam} ${c.axis.toUpperCase()}`;
    if (zone === 'name') {
      Lr.current.menu({ x, y, kind: 'row_name', name: 'fprun', head: name, items: [
        { key: 'only', group: 'range', label: Lko('menu_row_only'), run: () => setShown([k]) },
        { key: 'hide', group: 'range', label: Lko('menu_row_hide'), run: () => setShown((shown ?? d.series.map(keyOf)).filter((x) => x !== k)) },
        { key: 'all', group: 'range', label: Lko('menu_row_all'), run: () => setShown(null) },
      ] });
      return;
    }
    Lr.current.menu({ x, y, kind: 'value_axis', name: 'fprun', head: `${name} 값 축`, items: [
      { key: 'fit_row', group: 'range', label: `${Lko('value_fit')} (이 줄)`, run: () => setManualOf(k)(null) },
      { key: 'equal', group: 'range', label: `${Lko('equal_scale')} ${common ? '끄기' : '켜기'}`, run: () => setCommon(!common) },
      { key: 'range_input', group: 'range', label: Lko('menu_range_input'), run: () => setRangeEdit({ key: k, name, x, y }) },
      { key: 'autofit', group: 'range', label: `${Lko('auto_value_fit')} ${autoFit ? '끄기' : '켜기'}`, run: () => setAutoFit(!autoFit) },
    ] });
  };
  const barNameMenu = (bi: number, x: number, y: number) => {
    const b = d.bars[bi]; if (!b) return;
    Lr.current.menu({ uid: b.uid, x, y, kind: 'bar_name', name: 'fprun', head: b.label, items: [
      { key: 'open', group: 'open', label: Lko('menu_open_bar'), run: () => toBar(bi, null) },
      { key: 'zoom_bar', group: 'range', label: Lko('menu_zoom_bar'), run: () => zoomToBar(bi) },
      { key: 'anim', group: 'play', label: '애니메이션 보기 (이 bar)', run: () => { Lr.current.anim?.open(animCtx(), b.l0 != null && b.l1 != null ? { from: [b.uid, b.l0], to: [b.uid, b.l1] } : null); } },
      barOutItem(b.uid),
    ] });
  };
  /** A right click on a chart (3.1): a row's name / value axis → its menu; on the plot — inside the span → the span's menu;
   *  outside the span → the span let go, no menu; else the point under the mouse chosen and its menu. */
  const onContext = (col: number, c: FpRunSeries, zone: 'plot' | 'value' | 'name', x: number, y: number) => {
    if (zone !== 'plot') { rowMenu(c, zone, x, y); return; }
    const k = snap(col);
    if (sel && k >= sel.a && k < sel.b) { spanMenu(sel.a, sel.b, x, y); return; }
    if (sel) { clearSpan(); return; }
    choose(k, c.cam); pointMenu(k, c.cam, x, y);
  };
  const onMenuKey = (rect: DOMRect) => {  // the menu key · Shift + F10: the selection's menu at the chart
    const x = rect.left + rect.width / 3, y = rect.top + rect.height / 2;
    if (sel) spanMenu(sel.a, sel.b, x, y); else if (point) pointMenu(point.col, point.cam, x, y);
  };
  const onCopy = () => { if (sel) void copyCols(sel.a, sel.b); else if (point) void copyCols(point.col, point.col + 1); };
  // the span's numbers on the state line (as a spreadsheet's status bar): the first shown row's mean · range · slope
  // RC8 F · rc6 #7: on [전체 층] the odd and even layers are two lines (their offset is the design stagger) — the span's
  // range and slope over both mixed are the offset, not the change: they are given per parity
  const selStats = (() => {
    if (!sel || !charts[0]) return null;
    const c = charts[0];
    const one = barOf(sel.a) === barOf(Math.max(sel.a, sel.b - 1));
    const of = (par: Parity) => {
      const xs0: number[] = [], ys0: number[] = [];
      for (let k = 0; k < (c.v ?? c.lo ?? []).length; k++) {
        const col = x0 + k * d.step; if (col < sel.a || col >= sel.b) continue;
        const cv = columnValues(c, k, par, d.layer_of.odd); if (!cv) continue;
        xs0.push(d.layer_of.layer[k]); ys0.push((cv[0] + cv[1]) / 2);
      }
      if (ys0.length < 2) return null;
      const mx = xs0.reduce((a, b) => a + b, 0) / xs0.length, my = ys0.reduce((a, b) => a + b, 0) / ys0.length;
      const sxx = xs0.reduce((a, x) => a + (x - mx) ** 2, 0), sxy = xs0.reduce((a, x, i) => a + (x - mx) * (ys0[i] - my), 0);
      return { mean: my, range: Math.max(...ys0) - Math.min(...ys0), slope: one && sxx ? (sxy / sxx) * 100 : null };
    };
    const parts = V.parity === 'all' ? ([['홀', of('odd')], ['짝', of('even')]] as const).filter(([, v]) => v != null) as [string, NonNullable<ReturnType<typeof of>>][]
      : ([[V.parity === 'odd' ? '홀' : '짝', of(V.parity as Parity)]] as const).filter(([, v]) => v != null) as [string, NonNullable<ReturnType<typeof of>>][];
    if (!parts.length) return null;
    const say = (v: { mean: number; range: number; slope: number | null }) => `평균 ${fmt(v.mean, 2)} µm · 범위 ${fmt(v.range, 2)} µm${v.slope != null ? ` · 기울기 ${fmt(v.slope, 2)} µm/100층` : ''}`;
    return { name: rowName(c), text: parts.map(([w, v]) => `${parts.length > 1 ? `${w} ` : ''}${say(v)}`).join(' | ') };
  })();
  const nav2 = { full: [0, Math.max(1, axis?.bars.length ?? 1)] as [number, number], zoom, tool, setZoom,
    uAt: (px: number) => (timeAxis && tv ? uOfCol(timeOf!.back(tv[0] + (px / CW) * (tv[1] - tv[0]))) : ax ? ax.u(px) : 0), colOfU: (u: number) => colOfU(u, d.bars) ?? 0, setTool, colAt, onStep: step, onNudge: nudge,
    panPx: timeAxis && zoom ? panTime : undefined, // (R-4: the time axis pans in time)
    spanZoom: sel ? () => zoomToCols(sel.a, sel.b) : undefined, // (R-3: the button at the span's end — the same as the command)
    hasSel: () => !!(sel || point),
    onEnter: Lr.current.hosted ? (col: number, cam?: string) => openAt(snap(col), cam) : undefined, // (step 10 · U-43: a 2판 window — Enter opens the bar; the double click is the detail pane)
    ...(Lr.current.hosted ? { // (review S4-23 (나) · U-80: UI_02's keys in a 2판 window)
      onLayer: (dir: -1 | 1, big: boolean) => layerStep(dir * (big ? 10 : 1)), // (B-20: the layer itself, ± 1 · ± 10 — a thinned column holds several)
      onSpanStep: spanStep,
      onHomeAll: () => { setZoom(null); setVaxes({}); setFit((n) => n + 1); },
    } : {}),
    onPoint: (col: number, cam: string, exact?: { bar: number; layer: number }, lane?: 'odd' | 'even') => choose(snap(col, lane), cam, exact, lane), onOpen: (col: number, cam?: string) => { const look = Lr.current.look; const ci = look ? colInfo(snap(col)) : null; if (look && ci && d.bars[ci.bar]) look(d.bars[ci.bar].uid); else openAt(snap(col), cam); }, // (step 8 · U-43: a 2판 window — the detail pane)
    onSpan: (a: number, b: number) => { const s2 = { a: snap(a), b: snap(b) + 1 }; setSel(s2); followSpan(s2); }, onOpenSpan: (a: number, b: number) => openSpan(snap(a), snap(b) + 1),
    onHover: (c0: number | null) => { const col = c0 == null ? null : snap(c0); const ci = col == null ? null : colInfo(col); Lr.current.setPointer(ci ? d.bars[ci.bar]?.uid ?? null : null, ci?.layer ?? null); }, // (RC6 MULTIWINDOW 4.1: no React state — the marks layers listen)
    onClear: () => { if (sel) { clearSpan(); return; } setPoint(null); if (Lr.current.getSelection().uid) pick(null); }, fit, onContext, onMenuKey, onCopy }; // (Esc: the span first, then the point — U-7)
  const condWords = condW(L.w, rtc, (u) => d.bars.find((b) => b.uid === u)?.label ?? u, rtOut.size, condText(rtc, (u) => d.bars.find((b) => b.uid === u)?.label ?? u, rtOut.size)); // (step 13)
  const w = L.w;
  const frameBits: FrameBits | null = chrome === 'frame' ? {
    line: diag?.verdict ?? null,
    notes: [
      ...(point && pointInfo && pointBar ? [{ id: 'point', text: w('baro.fprun.note.point', { bar: pointBar.label, layer: lyr(L.hosted, point.layer ?? pointInfo.layer, pointBar), par: parW(w, point.layer != null ? point.layer % 2 === 1 : pointInfo.odd), ng: pointBar.ng ? ' · NG' : '' }, ''), short: { name: w('baro.fprun.note.pointShort', {}, '점'), text: pointBar.label } }] : []),
      ...(sel && selBar ? [{ id: 'sel', text: w('baro.fprun.note.sel', { span: selBar[1] === selBar[0] ? w('baro.fprun.span.in', { bar: d.bars[selBar[0]]?.label ?? '', a: lyr(L.hosted, ends(sel)[0], d.bars[selBar[0]]) ?? '?', b: lyr(L.hosted, ends(sel)[1], d.bars[selBar[0]]) ?? '?' }, '') : w('baro.fprun.span.across', { bar0: d.bars[selBar[0]]?.label ?? '', a: lyr(L.hosted, ends(sel)[0], d.bars[selBar[0]]) ?? '?', bar1: d.bars[selBar[1]]?.label ?? '', b: lyr(L.hosted, ends(sel)[1], d.bars[selBar[1]]) ?? '?' }, '') }, ''), short: { name: w('baro.fprun.note.selShort', {}, '선택'), text: w('baro.fprun.note.selShort', {}, '선택') } }] : []),
      ...(zoom ? [{ id: 'zoom', text: w('baro.fprun.note.zoom', { a: barAtU(zoom[0]), b: barAtU(zoom[1] - 1e-6) }, ''), short: { name: w('baro.fprun.note.zoomShort', {}, '확대'), text: w('baro.fprun.note.zoomShort', {}, '확대') } }] : []),
      ...(condWords ? [{ id: 'cond', text: w('baro.fprun.note.cond', { words: condWords }, ''), short: { name: w('baro.fprun.note.cond', { words: condWords }, ''), text: w('baro.fprun.note.condShort', {}, '조건') } }] : []),
      ...(stitch ? [{ id: 'stitch', text: w('baro.fprun.note.stitch', { label: stitchW(w, stitch) }, ''), short: { name: w('baro.fprun.note.stitchName', {}, '이어 보기'), text: w('baro.fprun.note.stitchShort', {}, '이어') } }] : []),
      ...(d.hidden_ng > 0 ? [{ id: 'ng', text: w('baro.fprun.note.ng', { n: d.hidden_ng }, '') }] : []),
      ...(d.missing_range > 0 ? [{ id: 'range', text: w('baro.fprun.note.range', { n: d.missing_range }, '') }] : []),
      ...(copied ? [{ id: 'copied', text: copied }] : []),
      ...(d.step > 1 ? [{ id: 'thin', text: w('baro.fprun.note.thin', {}, ''), short: { name: w('baro.fprun.note.thin', {}, ''), text: w('baro.fprun.note.thinShort', {}, '솎음') } }] : []),
    ],
  } : null;
  const frameKey = frameBits ? JSON.stringify(frameBits) : '';
  const own = chrome !== 'frame';
  return (
    <div className="fprun" ref={boxRef} data-testid="fprun" data-step={d.step} data-x={d.x} data-window={`${x0}-${x1}`} data-view={zoom && win ? `${win[0]}-${win[1]}` : ''} data-zoom={zoom ? zoom.join('-') : ''} data-xmode={timeAxis ? 'time' : 'join'} data-tv={tv ? `${Math.round(tv[0])}|${Math.round(tv[1])}|${CW}` : ''} /* (R-4: the time window on screen · the canvas width — the pan check reads it) */
      data-tool={tool} data-sel={sel ? `${sel.a}-${sel.b}` : ''}>
      {frameBits && <FrameReport bits={frameBits} k={frameKey} onFrame={onFrame} />}
      {own ? (RT.diagSay ?? <DiagLine diag={diag} outliers={[...rtOut]} testid="fprun-diag" err={diagErr} onRetry={diagRetry} />) : RT.diagSay /* (step 11: the verdict goes to the head; waiting · failed stay here) */}
      {!own && rangeEdit && <RangeEdit at={rangeEdit} cur={vaxes[rangeEdit.key] ?? null} onDone={(v) => { if (v) setManualOf(rangeEdit.key)(v); setRangeEdit(null); }} />}
      {own && <ChartTools name="fprun" split value={{ cur: value, set: setValue, note: { actual: <CorrNote n={d.bars.reduce((k, b) => k + (b.n_corrected ?? 0), 0)} /> } }} tool={tool} setTool={setTool}
        onFullRange={() => setZoom(null)} onValueFit={() => { setVaxes({}); setFit((n) => n + 1); }} show={showMenu}
        openBar={{ can: !!(point || sel), run: () => { if (point) openAt(point.col, point.cam); else if (sel) openSpan(sel.a, sel.b); } }}
        place={here === 'detach' || !L.place ? undefined : { cur: here, set: (p) => { if (p === 'detach') handOff(); Lr.current.place?.(p); } }} /* (a separate window has its own [떠 있는 창으로 · ③ 에 붙이기] in its head — not twice: RF8) */
        png={() => exportPng(box.current, eq)} xlsx={api.fpRunXlsxUrl(eq, { dataset: V.dataset, product, rolls, value, ng, layers: stitch, ma, parity: V.parity })}>
        <label className="row" style={{ gap: 3 }}><input type="checkbox" data-testid="fprun-ng" checked={ng} onChange={(e) => setNg(e.target.checked)} /> NG 포함</label>
        <span className="seg" role="group" aria-label="가로축" title="실제 시각: bar 를 시작~끝 시각에 놓음 — 정지는 빈칸">
          {([['join', '이어 붙이기'], ['time', '실제 시각']] as const).map(([k, l]) => (
            <button key={k} type="button" className={xMode === k ? 'on' : ''} data-testid={`fprun-x-${k}`} disabled={k === 'time' && !timeOf} onClick={() => setXMode(k)}>{l}</button>))}
        </span>
        <StitchInput cur={stitch} set={(v) => { setStitch(v); setZoom(null); }} />
        <span className="seg" role="group" aria-label="줄" title="모드별: 네 모서리 카메라에서 이동 MD · CD, 간격 Δx · Δy, 회전 · 전단, 사다리꼴 X · Y (롤 경향 분석기와 같은 모드)">
          {([['cams', '카메라별'], ['modes', '모드별']] as const).map(([k, l]) => (
            <button key={k} type="button" className={rowsKind === k ? 'on' : ''} data-testid={`fprun-rows-${k}`} onClick={() => { setRowsKind(k); setVaxes({}); }}>{l}</button>))}
        </span>
        <span className="seg" role="group" aria-label="성분">
          {([['all', '전체', '값 그대로'], ['repeat', '반복', '모든 bar 에 같은 층 번호의 중앙값 R(k) 만 — bar 안에서 되풀이되는 모양'], ['flow', '흐름', '값 − R(k): 톱니를 뺀 이어진 선 — bar 를 넘는 흐름']] as const).map(([k, l, t]) => (
            <button key={k} type="button" className={partQ === k ? 'on' : ''} data-testid={`fprun-part-${k}`} disabled={k === 'flow' && value === 'rel'}
              title={k === 'flow' && value === 'rel' ? 'Datum 상대값에는 시작값이 없어 흐름을 볼 수 없음 — 값 종류를 보정값·측정값으로' : t} onClick={() => setPartKind(k)}>{l}</button>))}
        </span>
        {farApart && <span className="chip row" style={{ gap: 4 }} data-testid="fprun-far-apart" title="두 띠가 각각 값 축의 15 % 아래만 차지 — 움직임이 평평해 보임">홀수층과 짝수층이 멀리 떨어져 있습니다
          <button type="button" className="btn sm" data-testid="fprun-far-apart-two" onClick={() => V.setParitySplit(true)}>두 칸으로 보기</button></span>}{/* (RC6 7-0: in the tool row — on the state line it made the line wrap when a selection came, moving the charts) */}
        <button type="button" className="btn sm" data-testid="fprun-anim" title={L.animOff ?? '애니메이션 보기 — 화면의 롤 전체를 새 창에서 재생 (구간은 오른쪽 클릭 메뉴 · 상태 줄의 [재생])'} disabled={!L.anim}
          onClick={() => Lr.current.anim?.open(animCtx())}>▶ 애니메이션 보기</button>{/* (RC6 5-1: the tool row's end) */}
        <button type="button" className={`btn sm${overlayOn ? ' on' : ''}`} aria-pressed={overlayOn} data-testid="fprun-overlay" title="겹쳐 보기 — 모든 bar 를 층 축 위에 겹침(반복 성분 · 이상 bar), 떠 있는 창"
          onClick={() => setOverlayOn(!overlayOn)}>겹쳐 보기</button>
      </ChartTools>}
      {overlayOn && (  // RC6 7-1 겹쳐 보기 (design 9.2) — the shared window frame
        <ChartWindow id="overlay" title={<b>겹쳐 보기</b>} testid="overlay-window" titleTestid="overlay-window-title" resizeTestid="overlay-window-resize"
          initial={() => ({ x: Math.max(8, window.innerWidth - 900), y: 100, w: Math.min(880, window.innerWidth - 16), h: Math.min(720, window.innerHeight - 110) })}
          onClose={() => setOverlayOn(false)}>
          {({ w, h }) => <div style={{ height: h - 44, overflow: 'auto', padding: '0 6px' }}
            onPointerDown={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()} onWheel={(e) => e.stopPropagation()}>{/* (a child of the run chart in React: its own drag · wheel handlers must not take these) */}
            <OverlayView eq={eq} product={product} rolls={rolls} kind={rowsKind} outliers={rtOut} selUid={selUid ?? null} onBar={(u) => onBar?.(u)} W={w - 24} /></div>}
        </ChartWindow>
      )}
      {own && (rowsKind === 'modes' ? <div className="row small muted" style={{ gap: 4 }} data-testid="fprun-modes-note">
        {d.series.length ? '모드 8줄 — 네 모서리 카메라의 DX · DY 에서 (µm, 롤 경향 분석기와 같은 모드)' : '모서리 카메라 넷이 없어 모드로 나눌 수 없음 — [카메라별] 로 보세요'}</div>
        : <div className="row small" style={{ gap: 4, flexWrap: 'wrap' }}>
        {(['all', 'x', 'y', 'corner', 'none'] as const).map((k) => (
          <button key={k} type="button" className="btn sm" data-testid={`fprun-bundle-${k}`} onClick={() => bundle(k)}>{{ all: '모두', x: 'X만', y: 'Y만', corner: '모서리만', none: '없음' }[k]}</button>))}
        {d.series.map((s) => {
          const on = !shown || shown.includes(keyOf(s));
          return <button key={keyOf(s)} type="button" className={`chip cam-chip${on ? ' on' : ''}`} aria-pressed={on} data-testid="fprun-chip" data-on={on ? 1 : 0}
            onClick={() => setShown(on ? (shown ?? d.series.map(keyOf)).filter((k) => k !== keyOf(s)) : [...(shown ?? []), keyOf(s)])}>{rowName(s)}</button>;
        })}
      </div>)}
      {own && <div className="row small chart-sel" style={{ minHeight: 72, flexWrap: 'wrap', alignContent: 'flex-start' }}>  {/* the state line: zoom · selection · point · stitch — two rows kept: a choice never moves the charts down under the mouse (prerelease U3, P132) */}
        {zoom && <span className="chip accent" data-testid="fprun-chip-zoom">확대: {barAtU(zoom[0])}~{barAtU(zoom[1] - 1e-6)} <button type="button" className="btn sm" aria-label="확대 해제" onClick={() => setZoom(null)}>✕</button></span>}
        {sel && selBar && <span className="chip accent row" style={{ gap: 4, minWidth: 0, flexShrink: 1 }} data-testid="fprun-chip-sel">
          선택: {selBar[1] === selBar[0] ? `${d.bars[selBar[0]]?.label} · ${ends(sel)[0] ?? '?'}~${ends(sel)[1] ?? '?'}층`
            : `${d.bars[selBar[0]]?.label} ${ends(sel)[0] ?? '?'}층 ~ ${d.bars[selBar[1]]?.label} ${ends(sel)[1] ?? '?'}층`}
          {selStats && <span className="muted" data-testid="fprun-sel-stats" style={{ minWidth: 0, flexShrink: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={`${selStats.name} ${selStats.text}`}> · {selStats.name} {selStats.text}</span>}
          <button type="button" className="btn sm" data-testid="fprun-open" onClick={() => (selBar[0] === selBar[1] ? openSpan(sel.a, sel.b) : chain(Array.from({ length: selBar[1] - selBar[0] + 1 }, (_, i) => selBar[0] + i)))}>{selBar[0] === selBar[1] ? 'Bar 보기에서 열기' : `Bar 보기에서 차례로 보기 (${selBar[1] - selBar[0] + 1}개)`}</button>
          <button type="button" className="btn sm" data-testid="fprun-sel-zoom" onClick={() => zoomToCols(sel.a, sel.b)}>확대</button>
          {selBar[0] === selBar[1] && <button type="button" className="btn sm" data-testid="fprun-stitch-sel" onClick={() => { setStitch(`${ends(sel)[0]}-${ends(sel)[1]}`); setZoom(null); setSel(null); }}>이 구간 이어 보기</button>}
          <button type="button" className="btn sm" data-testid="fprun-sel-fit" onClick={() => fitSpan(sel.a, sel.b)} title="구간 안의 값으로 값 맞춤">값 맞춤</button>
          <button type="button" className="btn sm" data-testid="fprun-sel-play" title={L.animOff ?? '이 구간을 애니메이션으로 재생 (새 창)'} disabled={!L.anim} onClick={() => Lr.current.anim?.open(animCtx(), animSpan(sel))}>재생</button>
          <button type="button" className="btn sm" data-testid="fprun-rt-only" title={`${Lko('menu_rt_only')} — ${Ltip('menu_rt_only')}`} onClick={() => { RTr.current.set({ only: selBars().map((i) => d.bars[i].uid), drop: [] }); setSel(null); }}>bar 만 분석</button>
          <button type="button" className="btn sm" data-testid="fprun-rt-drop" title={`${Lko('menu_rt_drop')} — ${Ltip('menu_rt_drop')}`} onClick={() => { RTr.current.drop(selBars().map((i) => d.bars[i].uid)); setSel(null); }}>bar 빼고 분석</button>
          <button type="button" className="btn sm" data-testid="fprun-rt-cause" title={`${Lko('menu_rt_cause')} — ${Ltip('menu_rt_cause')}`} onClick={() => { RTr.current.set({ only: selBars().map((i) => d.bars[i].uid), drop: [] }); setSel(null); toCause(); }}>원인 분석</button>{/* (the menu's item has its button — INTERACTION 3.1) */}
          <button type="button" className="btn sm" data-testid="fprun-sel-copy" onClick={() => { void copyCols(sel.a, sel.b); }} title={`값 복사 — ${keyName()}+C`}>복사</button>
          <XlsxButton name="fprun-sel" testid="fprun-sel-xlsx" file="fp-run.xlsx" url={api.fpRunXlsxUrl(eq, { dataset: V.dataset, product, rolls, value, ng, layers: stitch, ma, parity: V.parity, x0: sel.a, x1: sel.b })} /> {/* (RC7 묶음 7: 1 s → 만드는 중, 3 s → [취소]) */}
          <button type="button" className="btn sm" data-testid="fprun-sel-clear" onClick={() => setSel(null)}>해제</button></span>}
        {copied && <span className="chip small" data-testid="fprun-copied">{copied}</span>}
        {condText(rtc, (u) => d.bars.find((b) => b.uid === u)?.label ?? u, rtOut.size) && <span className="chip accent row" style={{ gap: 4 }} data-testid="fprun-rt-cond">분석 조건: {condText(rtc, (u) => d.bars.find((b) => b.uid === u)?.label ?? u, rtOut.size)}
          <button type="button" className="btn sm" onClick={() => RTr.current.set({ out: 'in', only: null, drop: [] })}>모든 bar 로</button></span>}
        {rangeEdit && <RangeEdit at={rangeEdit} cur={vaxes[rangeEdit.key] ?? null} onDone={(v) => { if (v) setManualOf(rangeEdit.key)(v); setRangeEdit(null); }} />}
        {point && pointInfo && pointBar && <span className="chip row" style={{ gap: 4 }} data-testid="fprun-point">
          점: <b>{pointBar.label}</b> · {point.layer ?? pointInfo.layer}층 ({(point.layer != null ? point.layer % 2 === 1 : pointInfo.odd) ? '홀' : '짝'}){pointBar.ng ? ' · NG' : ''}
          <button type="button" className="btn sm" data-testid="fprun-point-open" onClick={() => openAt(point.col, point.cam)}>Bar 보기에서 열기</button>
          <button type="button" className="btn sm" data-testid="fprun-point-tab" title="Bar 보기를 새 탭에서 열기 (연동 없음)" onClick={() => { const h = hrefOf(point.bar ?? pointInfo.bar, point.layer ?? pointInfo.layer); if (h) window.open(h, '_blank'); }}>새 탭</button>
          <button type="button" className="btn sm" data-testid="fprun-point-zoom" onClick={() => zoomToBar(point.bar ?? pointInfo.bar)}>이 bar 로 확대</button>
          <button type="button" className="btn sm" data-testid="fprun-point-copy" title={`값 복사 — ${keyName()}+C`} onClick={() => { void copyCols(point.col, point.col + 1); }}>복사</button>
          {(() => { const it = barOutItem(pointBar.uid); return <button type="button" className="btn sm" data-testid="fprun-point-rt" title={Ltip(it.key === 'rt_bar_in' ? 'menu_rt_bar_in' : 'menu_rt_bar_out')} onClick={it.run}>{it.key === 'rt_bar_in' ? '다시 넣기' : '분석에서 빼기'}</button>; })()}
          <button type="button" className="btn sm" aria-label="점 해제" onClick={() => setPoint(null)}>✕</button></span>}
        {stitch === '1-20' && onToDatum && <button type="button" className="btn sm" data-testid="fprun-to-datum" onClick={onToDatum}>Datum 추세에서 보기</button>}
        {stitch && <span className="chip accent" data-testid="fprun-chip-stitch">이어 보기: {stitchLabel(stitch)} <button type="button" className="btn sm" aria-label="이어 보기 해제" onClick={() => setStitch(null)}>✕</button></span>}
        {d.hidden_ng > 0 && <button type="button" className="chip" data-testid="fprun-hidden-ng" onClick={() => setNg(true)}>NG {d.hidden_ng}개 숨김</button>}
        {d.missing_range > 0 && <span className="chip warn">범위 없음 {d.missing_range}개</span>}
      </div>}
      {own && <FprunInfo d={d} colInfo={colInfo} charts={charts} at={timeOf?.at} parity={V.parity as Parity} place={{ eq, product: product ?? null, rolls }} hint={<ChartHint main="bar" />} />}
      {V.setTurn && <div className="turn-sticky" data-testid="turn-sticky">{/* (the turn's buttons and head stay in view while the rows below are scrolled to — FP3's rows with what turns them) */}
      <TurnBar turn={V.turn ?? { degs: {} }} set={V.setTurn} w={w}
        off={flipAx !== 'off' ? w('baro.turn.mirrorOn', {}, '뒤집어 보기가 켜져 있음 — 끄면 돌려 볼 수 있음') : null} />
      {turnOn && V.setTurn && <TurnHead turn={turnOn} off={() => V.setTurn!({})} w={w} whatif={V.turnWhatif ?? null}
        hidden={lim || camOn ? w('baro.turn.hidden', {}, '돌려 보는 동안 그 줄에서 감춤 — 추세 띠 · 분석 표지 · 한계 판정') : null} />}
      {turnOn && turnFreed > 0 && <div className="small muted" data-testid="turn-freed" style={{ padding: '0 8px' }}>{w('baro.turn.freed', { n: turnFreed }, `돌린 줄 ${turnFreed} 개의 손으로 정한 값 범위를 풀고 다시 맞춤`)}</div>}
      </div>}
      {(othersOn || flipAx !== 'off') && <div className="fprun-guide-head small" data-testid="fprun-guide-head" style={{ padding: '2px 8px', display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        {!oneCam ? <span className="muted">{w('baro.fprun.guide.oneCam', {}, '카메라를 하나만 보이면 그려짐 (다른 셋의 가운데 값 · 뒤집어 보기)')}</span>
          : charts.filter((c) => guides[keyOf(c)]).map((c) => { const r = guides[keyOf(c)].r, r2 = guides[keyOf(c)].r2 ?? null, fl = flipAx !== 'off' && turnedSource(flipAx, c.axis) != null, f = (x: number) => `${x < 0 ? '−' : '+'}${Math.abs(x).toFixed(2)}`;
            return <span key={keyOf(c)} data-testid="fprun-guide-rel" data-axis={c.axis} data-r={r == null ? '' : r.toFixed(3)}>{r == null ? w('baro.fprun.guide.none', { cam: c.cam, ax: c.axis.toUpperCase() }, `${c.cam} ${c.axis.toUpperCase()}: 다른 셋과의 관계 — (값 부족)`)
              : fl ? w('baro.fprun.guide.relFlip', { cam: c.cam, ax: c.axis.toUpperCase(), r: f(r), r2: r2 == null ? '—' : f(r2) }, `${c.cam} ${c.axis.toUpperCase()}: 다른 셋과의 관계 ${f(r)} → ${r2 == null ? '—' : f(r2)}`)
              : w('baro.fprun.guide.rel', { cam: c.cam, ax: c.axis.toUpperCase(), r: f(r) }, `${c.cam} ${c.axis.toUpperCase()}: 다른 셋과의 관계 ${f(r)}`)}</span>; })}
        {oneCam && flipAx !== 'off' && <b data-testid="fprun-guide-only">{w('baro.fprun.guide.only', {}, '보이기만 — 자료와 판정은 그대로')}</b>}
        {oneCam && ( /* (검토 S7-98 §1: the three lines' legend — this camera · the other three's median (dashed) · flipped (faint)) */
          <span className="muted" data-testid="fprun-guide-legend" style={{ display: 'inline-flex', gap: 10, alignItems: 'center' }}>
            <span><svg width={18} height={6} aria-hidden><line x1={0} x2={18} y1={3} y2={3} stroke="currentColor" strokeWidth={2} /></svg> {w('baro.fprun.guide.lg.this', {}, '이 카메라')}</span>
            {othersOn && <span><svg width={18} height={6} aria-hidden><line x1={0} x2={18} y1={3} y2={3} stroke="currentColor" strokeWidth={1.4} strokeDasharray="5 3" /></svg> {w('baro.fprun.guide.lg.med', {}, '다른 셋의 가운데')}</span>}
            {flipAx !== 'off' && <span><svg width={18} height={6} aria-hidden><line x1={0} x2={18} y1={3} y2={3} stroke="currentColor" strokeWidth={1.8} strokeOpacity={0.38} /></svg> {w('baro.fprun.guide.lg.flip', {}, '돌려 본 값(옅게)')}</span>}
          </span>)}
      </div>}
      <div style={{ position: 'relative' }}>
        {(() => {
          const chart = (c: FpRunSeries) => (split2 ? (  // 두 칸: the row in two lanes, 1.5 × its height — above the odd layers, below the even, each with its own value axis
            <div key={keyOf(c)} className="fprun-split" data-testid="fprun-split-row">
              {(['odd', 'even'] as const).map((pp) => (
                <Chart late={late} ph={ph} mark={V.fpMark} joinAll={V.fpJoinAll} key={pp} s={c} lane={pp} d={d} W={CW} H={Math.round(height * 0.75)} xs={xs} common={common ? span * commonK : null} shift={vaxes[`__s|${keyOf(c)}|${pp}`]?.[0] ?? 0} grid={grid ? gridStep || 'auto' : null} onCommonZoom={commonZoomOf(`${keyOf(c)}|${pp}`)} onCommonPan={commonPanOf(`${keyOf(c)}|${pp}`)} parity={pp} manual={vaxes[`${keyOf(c)}|${pp}`] ?? null}
                  setManual={setManualOf(`${keyOf(c)}|${pp}`)} autoFit={autoFit} limits={lim && !(c as TurnedSeries).turned} cams={camOn && !(c as TurnedSeries).turned ? camData ?? null : null} guide={guideOf(c)}
                  sel={sel} summary={summary && pp === 'even'} maOn={maOn} datumOn={datumOn} pointCol={point?.col ?? null} nav={nav2} />))}{/* (the row's strips once, under the lower lane) */}
            </div>
          ) : (
            <Chart late={late} ph={ph} mark={V.fpMark} joinAll={V.fpJoinAll} key={keyOf(c)} s={c} d={d} W={CW} H={height} xs={xs} common={common ? span * commonK : null} shift={vaxes[`__s|${keyOf(c)}`]?.[0] ?? 0} grid={grid ? gridStep || 'auto' : null} onCommonZoom={commonZoomOf(keyOf(c))} onCommonPan={commonPanOf(keyOf(c))} parity={V.parity} manual={vaxes[keyOf(c)] ?? null} setManual={setManualOf(keyOf(c))} autoFit={autoFit} limits={lim && !(c as TurnedSeries).turned} cams={camOn && !(c as TurnedSeries).turned ? camData ?? null : null}
              sel={sel} summary={summary} maOn={maOn} datumOn={datumOn} pointCol={point?.col ?? null} nav={nav2} guide={guideOf(c)} />
          ));
          const compRows = comps && d.components ? d.components.map((cp) => (  // R14 the layer components, the same axis (RC7 5-2: with the per-parity columns — without them a thinned row drew nothing)
            <Chart late={late} ph={ph} mark={V.fpMark} joinAll={V.fpJoinAll} key={`comp-${cp.key}`} s={{ ...cp, cam: cp.key, axis: 'x', datum: [], slope: [] }} title={cp.name} d={d} W={CW} H={COMP_H}
              xs={xs} common={null} parity={V.parity} sel={sel} summary={false} maOn={maOn} datumOn={false}
              pointCol={point?.col ?? null} nav={nav2} />)) : null;
          const pauses = Object.fromEntries(d.bars.map((b) => [b.uid, b.gap_before_min]));
          const top = <>{ax && !timeAxis ? <BarAxisHead axis={ax} pauses={pauses} selUid={selUid ?? null} testid="fprun-head" onBarContext={(_k, uid, x, y) => { const bi = d.bars.findIndex((b) => b.uid === uid); if (bi >= 0) barNameMenu(bi, x, y); }} /> : <Head d={d} W={CW} xs={xs} selUid={selUid ?? null} />}
            {band && <GradeBand d={d} W={CW} xs={xs} />}
            {rt && rtOn && <TrendStrips d={d} rt={rt} W={CW} xs={xs} show={rtShow} sel={selUid ?? null} onBar={onBar} onOpen={(bi) => openAt(d.bars[bi].i0)} only={rtc.out === 'only' ? rtOut : null} />}</>;
          // RC7 2-5: the selection outside the shown part — a mark at that edge (a click brings it into view)
          const offA = sel ? sel.a : point?.col ?? null, offB = sel ? sel.b - 1 : point?.col ?? null;
          const off = offA == null || offB == null ? null : xs(offB) < 0 ? 'left' : xs(offA) > CW ? 'right' : null;
          const offBar = offA != null ? d.bars[barOf(offA)] : undefined;
          const edge = off && offBar ? (
            <div className="row small" data-testid="fprun-edge" data-side={off} style={{ justifyContent: off === 'left' ? 'flex-start' : 'flex-end' }}>
              <button type="button" className="btn sm" title="선택이 보이는 곳 밖에 있습니다 — 누르면 그 자리로"
                onClick={() => (sel ? zoomToCols(sel.a, sel.b) : zoomToCols(offBar.i0, offBar.i1))}>
                {off === 'left' ? '◀ ' : ''}선택: {offBar.label}{point && !sel ? ` · ${pointInfo?.layer ?? ''}층` : ''} (화면 밖){off === 'right' ? ' ▶' : ''}</button></div>) : null;
          if (!two) return <>{top}{edge}{charts.map(chart)}{compRows}</>;
          const cams = charts.map((c) => c.cam).filter((c, i, a) => a.indexOf(c) === i);
          return (  // 2열: X left, Y right, a camera per line
            <div className="fprun-two" data-testid="fprun-two-grid">
              <div>{top}{edge}</div><div>{top}</div>
              {cams.flatMap((cam) => (['x', 'y'] as const).map((ax) => {
                const c = charts.find((x) => x.cam === cam && x.axis === ax);
                return c ? chart(c) : <div key={`${cam}${ax}`} />;
              }))}
              {compRows}
            </div>
          );
        })()}
        <div className="fprun-resize" data-testid="fprun-resize" title={L.w('baro.fprun.tip.resize', {}, '끌어서 차트 높이')}
          onPointerDown={(e) => {
            const y0 = e.clientY, h0 = height;
            const mv = (ev: PointerEvent) => setHeight(Math.max(60, Math.min(400, Math.round(h0 + ev.clientY - y0))), false);
            const up = (ev: PointerEvent) => {
              window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
              const h = Math.max(60, Math.min(400, Math.round(h0 + ev.clientY - y0)));
              setHeight(h);
            };
            window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
          }} />
      </div>
    </div>
  );
}

interface ChartNav {  // (units: the common bar axis — u; the chart's columns through colOfU)
  full: [number, number]; zoom: [number, number] | null; setZoom: (r: [number, number] | null) => void; tool: Tool; setTool: (t: Tool) => void;
  uAt: (px: number) => number; colOfU: (u: number) => number; colAt: (px: number) => number; panPx?: (dPx: number) => void; spanZoom?: () => void;
  onStep: (dir: -1 | 1) => void; onNudge: (dir: -1 | 1, big: boolean) => void; hasSel: () => boolean;
  onEnter?: (col: number, cam?: string) => void; // (step 10 · U-43)
  onLayer?: (dir: -1 | 1, big: boolean) => void; onSpanStep?: (dir: -1 | 1) => void; onHomeAll?: () => void; // (S4-23 (나))
  onContext: (col: number, c: FpRunSeries, zone: 'plot' | 'value' | 'name', x: number, y: number) => void; onMenuKey: (rect: DOMRect) => void; onCopy: () => void; onPoint: (col: number, cam: string, exact?: { bar: number; layer: number }, lane?: 'odd' | 'even') => void; onOpen: (col: number, cam?: string) => void;
  onSpan: (a: number, b: number) => void; onOpenSpan: (a: number, b: number) => void; onClear: () => void; onHover: (col: number | null) => void; fit: number;
}

/** RC5 6.1 이어 보기: [시작] ~ [끝] [층 | %] [적용] [해제] and the [Datum 1~20층] button (the server's layers= k1-k2 · p1-p2%).
 *  A wrong range (start > end, negative, empty) is not applied — the fields say so. */
function StitchInput({ cur, set }: { cur: string | null; set: (v: string | null) => void }) {
  const m = cur ? /^([\d.]+)-([\d.]+)(%?)$/.exec(cur) : null;
  const [a, setA] = useState(m?.[1] ?? ''), [b, setB] = useState(m?.[2] ?? ''), [unit, setUnit] = useState<'layer' | 'pct'>(m?.[3] ? 'pct' : 'layer');
  useEffect(() => { const x = cur ? /^([\d.]+)-([\d.]+)(%?)$/.exec(cur) : null; if (x) { setA(x[1]); setB(x[2]); setUnit(x[3] ? 'pct' : 'layer'); } }, [cur]);
  const na = Number(a), nb = Number(b);
  const bad = a === '' || b === '' || !Number.isFinite(na) || !Number.isFinite(nb) || na < 0 || nb < 0 || na > nb || (unit === 'pct' && nb > 100);
  const why = a === '' || b === '' ? '시작과 끝을 넣으세요' : na < 0 || nb < 0 ? '음수는 안 됩니다' : na > nb ? '시작이 끝보다 큽니다' : unit === 'pct' && nb > 100 ? '% 는 100 까지' : '';
  const apply = () => { if (!bad) set(`${na}-${nb}${unit === 'pct' ? '%' : ''}`); };
  return (
    <span className="row stitch-in" style={{ gap: 3 }} data-testid="fprun-stitch-in" data-bad={bad ? 1 : 0}>
      <span className="muted">이어 보기</span>
      <button type="button" className={`btn sm${cur === '1-20' ? ' primary' : ''}`} data-testid="fprun-stitch" onClick={() => set('1-20')}>Datum 1~20층</button>
      <input className={`input sm${bad && (a || b) ? ' invalid' : ''}`} style={{ width: 52 }} inputMode="decimal" aria-label="이어 보기 시작" data-testid="fprun-stitch-a" value={a}
        onChange={(e) => setA(e.target.value.trim())} onKeyDown={(e) => { if (e.key === 'Enter') apply(); }} title={bad ? why : undefined} />
      ~
      <input className={`input sm${bad && (a || b) ? ' invalid' : ''}`} style={{ width: 52 }} inputMode="decimal" aria-label="이어 보기 끝" data-testid="fprun-stitch-b" value={b}
        onChange={(e) => setB(e.target.value.trim())} onKeyDown={(e) => { if (e.key === 'Enter') apply(); }} title={bad ? why : undefined} />
      <span className="seg" role="group" aria-label="단위">
        {([['layer', '층'], ['pct', '%']] as const).map(([k, l]) => <button key={k} type="button" className={unit === k ? 'on' : ''} data-testid={`fprun-stitch-${k}`} onClick={() => setUnit(k)}>{l}</button>)}
      </span>
      <button type="button" className="btn sm" data-testid="fprun-stitch-apply" disabled={bad} title={bad ? why : '모든 bar 에서 이 층 범위만 이어 보기'} onClick={apply}>적용</button>
      <button type="button" className="btn sm" data-testid="fprun-stitch-clear" disabled={!cur} onClick={() => set(null)}>해제</button>
      {bad && (a || b) && <span className="small warn-txt" data-testid="fprun-stitch-why">{why}</span>}
    </span>
  );
}

function info(d: FpRun, col: number, colInfo: (c: number) => { k: number; bar: number; layer: number; odd: boolean } | null, charts: FpRunSeries[], at?: (c: number) => number, parity: Parity = 'all') {
  const ci = colInfo(col);
  if (!ci) return '';
  const b = d.bars[ci.bar];
  if (ci.layer < 0) { // U-136: a dummy layer (its machine number) — its values as the site wrote them, nothing else
    const dv = charts.map((s) => { const v = s.dv?.[ci.k] ?? null; return v == null ? null : `${rowName(s)} ${fmt(v, 1)}`; }).filter(Boolean).join(' · ');
    return `${b?.label ?? ''} · 더미 ${-ci.layer}층${b?.dest ? '(추정)' : ''}${dv ? ` — ${dv}` : ''}`;
  }
  const t = at ? new Date(at(col)) : null;
  const when = t && Number.isFinite(t.getTime()) ? ` · ${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}` : '';
  // RC5 6.2: the values of the charts shown, in the chosen value kind
  const vals = charts.map((s) => { const v = valueAt(s, ci.k, parity, d.layer_of.odd); return v == null ? null : `${rowName(s)} ${fmt(v, 1)}`; }).filter(Boolean).join(' · ');
  return `${b?.label ?? ''} · ${ci.layer}층(${ci.odd ? '홀' : '짝'})${when}${b?.ng ? ' · NG' : ''}${b?.restart ? ' · 재시작 ↻' : ''}${vals ? ` — ${vals}` : ''}`;
}

/** A chart's shown value at column index k for the parity (RC6 4.2: from the shown values — a thinned column: that parity's
 *  moving average there, else the middle of its min · max). */
function valueAt(s: FpRunSeries, k: number, parity: Parity = 'all', odd: readonly boolean[] = []): number | null {
  if (s.v) { const c = columnValues(s, k, parity, odd); return c ? c[0] : null; }
  const m = parity === 'all' ? s.ma[k] : maValue(s, k, parity, odd);
  if (m != null) return m;
  const c = columnValues(s, k, parity, odd);
  return c ? (c[0] + c[1]) / 2 : null;
}

function Head({ d, W, xs, selUid }: { d: FpRun; W: number; xs: (c: number) => number; selUid: string | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { pc, pf, on } = usePaint(); // the colour and size step (ARCH_05 6.9 ⑥-가): the old frame keeps its values
  const cvEpoch = useCanvasEpoch(); // (검토 S7-163d B: drawn again after the GPU lost the canvas · the page shown again)
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const { ctx } = fitCanvas(c, W, HEAD); // (하얘짐 A: the backing only when its size changes)
    ctx.font = pf('label', '10px system-ui');
    ctx.textBaseline = 'top';
    let last = -1e9;
    d.bars.forEach((b) => {
      const x = xs(b.i0);
      if (x > W || xs(b.i1) < 0) return;
      if (b.uid === selUid) { ctx.fillStyle = pc('chart-select-wash-2', 'rgba(31,95,191,0.18)'); ctx.fillRect(x, 0, xs(b.i1) - x, HEAD); }
      ctx.fillStyle = pc('chart-tick', ink('#5B6470'));
      ctx.fillRect(x, 20, 1, HEAD - 20);
      const label = `${b.label}${b.ng ? ' NG' : ''}${b.restart ? ' ↻' : ''}`;
      const lw = ctx.measureText(label).width; // (room after the last name's end — RF7)
      if (x + 2 > last + 6) { ctx.fillStyle = b.ng ? pc('status-warn', '#B45309') : pc('chart-label', ink('#1C1F24')); ctx.fillText(label, x + 2, 2); last = x + 2 + lw; }
      if (b.gap_before_min) {
        ctx.fillStyle = pc('chart-event', '#7A4FD0');
        const gap = `⏸ ${Math.round(b.gap_before_min)}분`;
        if (!on) ctx.fillText(gap, x + 2, 12);
        else { // new frame: names are 14 px — the pause goes on the same line after the name, at tick size, not under it
          ctx.font = pf('tick', '10px system-ui'); const gx = Math.max(x + 2, last + 6);
          if (gx + ctx.measureText(gap).width < xs(b.i1)) { ctx.fillText(gap, gx, 4); last = gx + ctx.measureText(gap).width; }
          ctx.font = pf('label', '10px system-ui');
        }
      }
    });
  }, [cvEpoch, d, W, xs, selUid, pc, pf, on]);
  return <canvas ref={ref} className="fprun-head" data-testid="fprun-head" />;
}

/** R14 the layer grade of every column as a colour band (a thinned column: its worst layer). */
/** A row's name: a camera's axis (FP1 X) or a mode (이동 MD — RC6 4-2, from the dictionary). */
const rowName = (s: FpRunSeries) => (s.axis === 'm' ? Lko(`rtmode_${s.cam}`) : `${s.cam} ${s.axis.toUpperCase()}`);
const rowNameW = (w: Wf, s: FpRunSeries) => (s.axis === 'm' ? w(`baro.lbl.rtmode_${s.cam}`, {}, Lko(`rtmode_${s.cam}`)) : `${s.cam} ${s.axis.toUpperCase()}`);
/** The analysis condition in words (as lib/rollTrend's condText — from keys in a 2판 window). */
function condW(w: Wf, c: { only?: string[] | null; drop: string[]; out?: string }, lab: (u: string) => string, nOut: number, old: string): string {
  const p: string[] = [];
  if (c.only?.length) p.push(w('baro.fprun.cond.only', { a: lab(c.only[0]), b: lab(c.only[c.only.length - 1]) }, ''));
  if (c.drop.length) p.push(c.drop.length === 1 ? w('baro.fprun.cond.drop1', { a: lab(c.drop[0]) }, '') : w('baro.fprun.cond.dropN', { a: lab(c.drop[0]), b: lab(c.drop[c.drop.length - 1]), n: c.drop.length }, ''));
  if (c.out === 'out') p.push(w('baro.fprun.cond.out', { n: nOut }, ''));
  if (c.out === 'only') p.push(w('baro.fprun.cond.outOnly', {}, ''));
  return p.length && p.every(Boolean) ? p.join(' · ') : old;
}
const OUT_MARK: Record<string, string> = { start: '▲', slope: '◆', shape: '●', jitter: '■' };
const OUT_NAME: Record<string, string> = { start: '시작값', slope: '기울기', shape: '모양', jitter: '흔들림' };

/** RC6 4-2 (design 9.1) the roll-trend analyzer's rows under the grade band, a slot per bar on this chart's columns: the
 *  type band (what the bar does — grows: its largest mode · an outlier bar · nothing), the reset row (a bar per boundary,
 *  0 ~ 100 %) and the outlier row (its kinds' marks). Click = that bar, double click = ④. */
function TrendStrips({ d, rt, W, xs, show, sel, onBar, onOpen, only = null }: { d: FpRun; rt: RollTrend; W: number; xs: (c: number) => number; show: Record<string, boolean>;
  sel: string | null; onBar?: (uid: string) => void; onOpen: (bar: number) => void; only?: Set<string> | null }) {
  const { pc, on } = usePaint();
  const { hosted, w: sw } = useWinLink(); // (step 11: the cells' words in the frame's tooltip · step 13: from keys)
  const at = useMemo(() => {
    const m = new Map<string, { cell: RtCell; rho: number | null; main: string; out?: RtOutlier }>();
    rt.rolls.forEach((ro) => {
      const s = ro.series, outs = new Map((ro.outlier_bars ?? []).map((o) => [o.uid, o]));
      s?.uids.forEach((u, i) => m.set(u, { cell: s.cell[i], rho: s.rho[i], main: s.main, out: outs.get(u) }));
    });
    return m;
  }, [rt]);
  const rows: ('band' | 'reset' | 'out')[] = (['band', 'reset', 'out'] as const).filter((k) => show[k]);
  const RH = { band: 10, reset: 14, out: 11 } as const;
  const H = rows.reduce((h, k) => h + RH[k] + 2, 0);
  let y = 0;
  const top = Object.fromEntries(rows.map((k) => { const t = y; y += RH[k] + 2; return [k, t]; }));
  return (
    <svg width={W} height={H} className="fprun-band" data-testid="fprun-rt" role="img" aria-label={sw('baro.fprun.rt.aria', {}, '유형 띠 · 되돌아감 · 이상 bar')} style={{ overflow: 'hidden' }}>
      {d.bars.map((b, bi) => {
        const a = at.get(b.uid), x0 = xs(b.i0), x1 = xs(b.i1);
        if (!a || x1 < 0 || x0 > W || (only && !only.has(b.uid))) return null; // (이상만: the outlier bars alone)
        const w = Math.max(1, x1 - x0 - 1), c = a.cell;
        const oldTip = `${b.label} · ${c.kind === 'grow' ? `자람 — ${Lko(`rtmode_${c.mode}`)} ${c.E >= 0 ? '+' : ''}${fmt(c.E, 2)} µm${marginWords(c.pct, c.level)}` : c.kind === 'bar' ? `이상 bar — ${c.what.map((k) => OUT_NAME[k] ?? k).join(' · ')}` : '경향 없음'}`
          + `${a.rho != null ? ` · 되돌아감 ${Math.round(a.rho * 100)} % (${Lko(`rtmode_${a.main}`)})` : ''}`;
        // (step 13: in a 2판 window the same words from keys — the engine's names from the server dictionary's terms)
        const tip = !hosted ? oldTip : (c.kind === 'grow'
          ? sw('baro.fprun.rt.grow', { bar: b.label, mode: sw(`baro.lbl.rtmode_${c.mode}`, {}, ''), e: `${c.E >= 0 ? '+' : ''}${fmt(c.E, 2)}`,
            margin: c.pct == null || !c.level ? sw('baro.fprun.rt.marginNone', {}, '') : sw('baro.fprun.rt.margin', { pct: c.pct.toFixed(1), level: sw(`baro.fprun.level.${c.level}`, {}, '') }, '') }, '')
          : c.kind === 'bar' ? sw('baro.fprun.rt.bar', { bar: b.label, what: c.what.map((k) => sw(`baro.fprun.out.${k}`, {}, k)).join(' · ') }, '')
          : sw('baro.fprun.rt.none', { bar: b.label }, ''))
          + (a.rho != null ? sw('baro.fprun.rt.rho', { pct: Math.round(a.rho * 100), mode: sw(`baro.lbl.rtmode_${a.main}`, {}, '') }, '') : '');
        return (
          <g key={b.uid} {...(hosted ? { 'data-tip': tip } : {})} style={{ cursor: 'pointer' }} onClick={() => onBar?.(b.uid)} onDoubleClick={() => onOpen(bi)} data-testid="fprun-rt-bar" data-uid={b.uid} data-kind={c.kind} data-level={c.kind === 'grow' ? c.level ?? 'um' : ''}>
            {!hosted && <title>{tip}</title>}
            <rect x={x0} y={0} width={Math.max(1, x1 - x0)} height={H} fill="transparent" />  {/* (the whole slot answers the mouse, not only the marks) */}
            {show.band && <rect x={x0 + 0.5} y={top.band} width={w} height={RH.band} fill={c.kind === 'grow' ? levelColor(c.level) : c.kind === 'bar' ? pc('status-crit', WARNING_RED) : pc('chart-fill-neutral', '#ECEEF1')}
              opacity={c.kind === 'grow' ? 0.75 : 1} stroke={b.uid === sel ? pc('chart-select', '#1F5FBF') : undefined} strokeWidth={b.uid === sel ? 2 : 0} data-testid="fprun-rt-cell" />}
            {show.reset && (a.rho != null ? <rect x={x0 - 1.5} y={top.reset + RH.reset * (1 - Math.max(0, Math.min(1, a.rho)))} width={3} height={Math.max(0.5, RH.reset * Math.max(0, Math.min(1, a.rho)))}
              fill={pc('chart-mark-muted', '#5B6470')} data-testid="fprun-rt-rho" /> : <rect x={x0 - 0.5} y={top.reset + RH.reset - 1} width={1} height={1} fill={pc('chart-none', NONE_COLOR)} />)}
            {show.out && a.out && <text x={(x0 + x1) / 2} y={top.out + RH.out - 1} fontSize={on ? 12 : 9} textAnchor="middle" fill={pc('status-crit', WARNING_RED)} data-testid="fprun-rt-out">{a.out.kinds.map((k) => OUT_MARK[k] ?? '·').join('')}</text>}
          </g>);
      })}
    </svg>
  );
}

function GradeBand({ d, W, xs }: { d: FpRun; W: number; xs: (c: number) => number }) {
  const { w: gw } = useWinLink(); // (step 13 · S4-60: its title goes to the frame's tooltip by itself)
  const { pc } = usePaint();
  const ref = useRef<HTMLCanvasElement>(null);
  const g = useMemo(() => d.layer_of.grade ?? [], [d]);
  const cvEpoch = useCanvasEpoch(); // (검토 S7-163d B: drawn again after the GPU lost the canvas · the page shown again)
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const { ctx } = fitCanvas(c, W, BAND_H); // (하얘짐 A)
    g.forEach((v, k) => {
      if (v == null) return;
      const col = d.window[0] + k * d.step, a = xs(col), e = xs(col + d.step);
      ctx.fillStyle = pc(v >= 1 && v <= 5 ? `rank-${v}` : 'rank-none', GRADE_COLORS[('ABCDE'[v - 1] ?? 'none') as keyof typeof GRADE_COLORS] ?? GRADE_COLORS.none);
      ctx.fillRect(a, 0, Math.max(1, e - a), BAND_H);
    });
  }, [cvEpoch, d, W, xs, g, pc]);
  return <canvas ref={ref} className="fprun-band" data-testid="fprun-grade-band" data-n={g.filter((v) => v != null).length}
    title={gw('baro.fprun.tip.grade', {}, '층 등급 (A 초록 · B 연두 · C 노랑 · D 주황 · E 빨강)')} />;
}

function Chart({ s, d, W, H, xs, common, parity, sel, summary, maOn, datumOn, pointCol, nav, limits = false, cams = null, title, lane, manual = null, setManual = () => {}, autoFit = true, mark = 'dot', joinAll = false, late, ph = [], shift = 0, onCommonZoom, onCommonPan, grid = null, guide = null }: {
  ph?: PhMark[];
  guide?: { g: Guides; med: boolean; flip: boolean } | null; // (U-183 B: the row's guides — dashed median of the other three · the faint flipped line)
  grid?: number | 'auto' | null; // (U-141 ②: the value axis' grid — its step in µm · 자동 · none)
  shift?: number; onCommonZoom?: (f: number, shift: number) => void; onCommonPan?: (du: number) => void; // (U-141 ① — 같은 눈금: the window's scale · this row's centre)
  late?: Map<string, LateLayer[]>;
  mark?: 'dot' | 'line' | 'both' | 'hide'; joinAll?: boolean; // (RC6 8.1 층별 값 · 잇기 — given by the body: step 4)
  limits?: boolean; cams?: FpRunCams | null; title?: string; lane?: 'odd' | 'even'; // (lane: RC6 7-0 두 칸 — a row's odd or even lane)
  manual?: [number, number] | null; setManual?: (d: [number, number] | null) => void; autoFit?: boolean; // RC6 4.6 this row's own value axis (수동)
  s: FpRunSeries; d: FpRun; W: number; H: number; xs: (c: number) => number; common: number | null;
  parity: string; sel: Sel | null; summary: boolean;
  maOn: boolean; datumOn: boolean; pointCol: number | null; nav: ChartNav;
}) {
  const L = useWinLink(); // (step 6: the pointer through the window's adapter)
  const Lr = useRef(L); Lr.current = L;
  const { pc, pf, on } = usePaint(); // the colour and size step (ARCH_05 6.9 ⑥-가)
  const ref = useRef<HTMLCanvasElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const dots = useRef<[number, number, number][]>([]); // (RC7 B18: the thinned dots drawn — x, y, bar × 100000 + layer)
  const down = useRef<[number, number] | null>(null); // (where the last press was, on the plot)
  const [drag, setDragCols] = useState<DragShown | null>(null);
  const [markTip, setMarkTip] = useState<{ x: number; text: string } | null>(null); // RC5 6.3 an event ▽ / a segment under the mouse
  const px = (cx: number) => cx - (ref.current?.getBoundingClientRect().left ?? 0);
  // RC6 5 사건 표시: an event of the other parity's layer is not shown (an event's layer number: odd = 1, 3, …)
  const layerShown = (layer: number) => parity === 'all' || (parity === 'odd') === (layer % 2 === 1);
  const camMarks = useMemo(() => {  // RC5 6.3: this camera's events (▽, top 6–12 px) and segments (top bar) with their words
    const out: { a: number; e: number; ev: boolean; text: string }[] = [];
    if (!cams) return out;
    const ax = s.axis === 'x' ? 'dx' : 'dy', axName = s.axis === 'x' ? 'X' : 'Y';
    const KIND: Record<string, string> = { step: '계단 (Step)', kink: '꺾임 (Kink)', spike: '튐 (Spike)' };
    d.bars.forEach((b) => {
      const c = cams.bars[b.uid];
      if (!c || b.l0 == null || b.l1 == null) return;
      const colOf2 = (L: number) => b.i0 + ((Math.max(b.l0!, Math.min(b.l1!, L)) - b.l0!) / Math.max(1, b.l1! - b.l0!)) * Math.max(0, b.i1 - b.i0 - 1);
      c.events.filter((ev) => ev.cam === s.cam && ev.axis === ax && ev.layer >= b.l0! && ev.layer <= b.l1! && layerShown(ev.layer)).forEach((ev) => {
        const x = xs(colOf2(ev.layer));
        out.push({ a: x - 5, e: x + 5, ev: true, text: `${s.cam} ${axName} · ${b.label} ${lyr(L.hosted, ev.layer, b)}층 · ${KIND[ev.kind] ?? ev.kind}${ev.size_um != null ? ` ${ev.size_um >= 0 ? '+' : ''}${fmt(ev.size_um, 1)} µm` : ''}` });
      });
      c.segments.filter((g) => g.cam === s.cam && g.axis === ax && g.k_end >= b.l0! && g.k_start <= b.l1!).forEach((g) => {
        const sl = g.slope_um_per_100;
        out.push({ a: xs(colOf2(g.k_start)), e: xs(colOf2(g.k_end)), ev: false,
          text: `${s.cam} ${axName} · ${b.label} ${lyr(L.hosted, g.k_start, b)}~${lyr(L.hosted, g.k_end, b)}층 · ${sl == null ? '추세' : sl >= 0 ? '증가' : '감소'}${sl != null ? ` ${sl >= 0 ? '+' : ''}${fmt(sl, 1)} µm/100층` : ''}` });
      });
    });
    return out;
  }, [cams, d, s, xs, parity]); // eslint-disable-line react-hooks/exhaustive-deps
  const colAtClient = (cx: number) => nav.colAt(px(cx));
  const { ref: navRef, drag: dragU } = useChartNav({
    axis: 'x', full: nav.full, range: nav.zoom, setRange: nav.setZoom, unitAt: (cx) => nav.uAt(px(cx)), minSpan: MIN_BARS, panPx: nav.panPx, onSpanZoom: nav.spanZoom,
    tool: nav.tool, setTool: nav.setTool, name: 'fprun',
    onPoint: (u) => {  // (a press on a thinned dot: that dot's bar · layer — RC7 B18)
      const p = down.current;
      const hit = p ? dots.current.reduce<[number, number, number] | null>((b, t) => { const e = Math.hypot(t[0] - p[0], t[1] - p[1]); return e <= 4 && (!b || e < Math.hypot(b[0] - p[0], b[1] - p[1])) ? t : b; }, null) : null;
      nav.onPoint(nav.colOfU(u), s.cam, hit ? { bar: Math.floor(hit[2] / 100000), layer: hit[2] % 100000 } : undefined, lane); // (두 칸: the lane's parity — B32)
    }, onOpen: (u) => nav.onOpen(nav.colOfU(u), title ? undefined : s.cam),
    onEnter: nav.onEnter ? (u) => nav.onEnter!(nav.colOfU(u), title ? undefined : s.cam) : undefined, // (step 10 · U-43)
    onLayer: nav.onLayer, onSpanStep: nav.onSpanStep, onHomeAll: nav.onHomeAll, // (S4-23 (나): a 2판 window's UI_02 keys)
    onSpan: (a, b) => nav.onSpan(nav.colOfU(a), nav.colOfU(b)), onOpenSpan: (a, b) => nav.onOpenSpan(nav.colOfU(a), nav.colOfU(b)),
    onStep: nav.onStep, onNudge: nav.onNudge, hasSelection: nav.hasSel, onClear: nav.onClear,
    onContext: (u, cx, cy, target) => {  // RC6 3: the name (bold) → the row's menu; the rest of the label → the value axis' menu
      const inLabel = !!label.current && target instanceof Node && label.current.contains(target);
      const zone = !inLabel ? 'plot' : target instanceof Element && target.closest('b') ? 'name' : 'value';
      nav.onContext(nav.colOfU(u), s, zone, cx, cy);
      return true;
    },
    onMenuKey: () => { const r = ref.current?.getBoundingClientRect(); if (r) nav.onMenuKey(r); },
    onCopy: nav.onCopy,
    valueZone: (t) => !!label.current && t instanceof Node && label.current.contains(t),
    // RC6 4.6: the value axis made by hand (Shift + wheel over the row, the zoom key over its name, a pan across) → this row 수동
    onValueZoom: (f, at) => {
      const c = at ?? (lo + hi) / 2, k = Math.max(0.05, Math.min(20, f)), nlo = c - (c - lo) * k, nhi = c + (hi - c) * k;
      if (common != null && !manual && onCommonZoom) { onCommonZoom(k, (nlo + nhi) / 2 - (dom[0] + dom[1]) / 2); return; } // (U-141 ①: the common scale — this row stays in it)
      setManual([nlo, nhi]);
    },
    valueAt: (_cx, cy) => { const r = ref.current?.getBoundingClientRect(); return r ? lo + (1 - (cy - r.top - 4) / (H - 8)) * (hi - lo) : (lo + hi) / 2; },
    onValuePan: (dPx) => { if (!dPx) return; const du = (dPx / (H - 8)) * (hi - lo); if (common != null && !manual && onCommonPan) { onCommonPan(du); return; } setManual([lo + du, hi + du]); },
  });
  useEffect(() => { setDragCols(dragU ? { ...dragU, a: nav.colOfU(dragU.a), b: nav.colOfU(dragU.b) } : null); }, [dragU?.a, dragU?.b, dragU?.mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const x0 = d.window[0];
  const step = d.step;
  const n = (s.v ?? s.lo ?? []).length;
  const colOf = (k: number) => x0 + k * step;
  // RC6 4.1 · 4.2 값 맞춤 on this row's shown values: the parity's layers in the span on the screen now (the current zoom, not
  // the span of the answer still loading — C3), 80 % of the axis; no value in the span → the axis stays (4.7)
  const par = parity as Parity;
  // (review S5-20 §2 ②: windows opened side by side are compared — one bar's spike must not flatten the others: their fit
  //  leaves out the 1 % at each end, whatever the app's setting; the points beyond are marked at the edge)
  const [sideFit] = useWinOpt<boolean>('roll', 'fprun.bound', false);
  const fo = { ...fitOpts(), trim: interaction().fit_trim || !!sideFit }, foKey = JSON.stringify(fo);
  const fitted = useMemo(() => {  // (once per data · span · parity — not on every mouse move: a hover re-renders every row)
    const inView = (k: number) => { const x = xs(x0 + k * step); return x >= -0.5 && x <= W + 0.5; };
    return fitRow(s, par, d.layer_of.odd, inView, fo);
  }, [s, par, d.layer_of.odd, xs, x0, step, W, foKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // RC6 4.6 자동 · 수동: a 수동 row keeps the axis it was given; an 자동 row fits now — or, with "자동 값 맞춤" off, keeps its
  // last axis until [값 맞춤] (nav.fit) fits it once
  const kept = useRef<[number, number]>([-1, 1]);
  const lastFit = useRef(nav.fit);
  const fitNow = autoFit || lastFit.current !== nav.fit;
  const dom: [number, number] = fitNow && fitted ? fitted.domain : kept.current;
  useEffect(() => { kept.current = dom; lastFit.current = nav.fit; });
  const [lo, hi] = useMemo((): [number, number] => {
    if (manual) return manual;
    if (!common) return dom;
    const c = (dom[0] + dom[1]) / 2 + shift; // (U-141 ①: this row's own centre — moved by its pan · its zoom)
    return [c - common / 2, c + common / 2];
  }, [dom[0], dom[1], common, shift, manual?.[0], manual?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const ys = useCallback((v: number) => 4 + (1 - (v - lo) / (hi - lo)) * (H - 8), [lo, hi, H]);
  // RC6 8: how the layer values are drawn now — a layer's width on the screen decides (points ≥ 3 px with a 2.5 … 3.5 px
  // margin so a zoom at the edge does not flicker; a line ≥ 1 px; else the band), with the choice 층별 값 (8.1)
  const pxLayer = n > 1 && step === 1 ? Math.abs(xs(colOf(1)) - xs(colOf(0))) : 0;
  const wide = useRef(false);
  if (pxLayer >= 3.5) wide.current = true; else if (pxLayer < 2.5) wide.current = false;
  // RC7 5-1: zoomed far out (a layer under a few px) the choice still shows — [점] = points thinned per pixel column (its
  // smallest and largest kept, 홀 · 짝 apart), [선] = a line, [점 + 선] = both; the min–max band is gone (점 and 선 looked the same)
  const drawKind: 'points' | 'line' | 'both' | 'thin' | 'thinline' | 'hide' = mark === 'hide' ? 'hide'
    : wide.current ? (mark === 'dot' ? 'points' : mark)
    : mark === 'line' ? 'line' : mark === 'both' ? 'thinline' : 'thin';
  const cvEpoch = useCanvasEpoch(); // (검토 S7-163d B: drawn again after the GPU lost the canvas · the page shown again)
  const draw = useCallback(() => {
    const c = ref.current;
    if (!c) return;
    const TH = H + (summary ? SUM_H : 0);
    const { ctx } = fitCanvas(c, W, TH); // (하얘짐 A)
    c.dataset.drawn = String(Number(c.dataset.drawn ?? 0) + 1);
    { // U-141 ②: the grid under the values — faint lines · the value at the right end (a label too close to the last one left out)
      const g = gridLines(lo, hi, grid);
      const ga = theme() === 'dark' ? 0.8 : 0.5; // (review S6-14 §2 ①: on the dark paper the faint line must still be counted along)
      ctx.strokeStyle = pc('chart-mark-muted', ink('rgba(91,100,112,0.22)')); ctx.lineWidth = 1; ctx.globalAlpha = ga;
      let lastY = -1e9;
      for (const v of g.vals) { const y = Math.round(ys(v)) + 0.5; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.globalAlpha = 1; ctx.font = pf('tick', '12px system-ui'); ctx.fillStyle = pc('chart-tick', ink('#5B6470')); ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      for (const v of g.vals) { const y = ys(v); if (Math.abs(y - lastY) < 14 || y < 7 || y > H - 7) continue; ctx.fillText(fmt(v, g.step < 1 ? 1 : 0), W - 3, y); lastY = y; }
      ctx.textAlign = 'left';
      c.dataset.gridStep = String(g.step); c.dataset.gridN = String(g.vals.length); c.dataset.gridAlpha = String(ga);
    }
    const drawn = { lineRuns: { odd: 0, even: 0, all: 0 }, linePts: { odd: 0, even: 0, all: 0 }, linePar: new Set<string>(), maPts: 0, bars: new Set<number>() }; // (marks for the checks, 10.1 조작 9 · 15 ~ 17)
    // NG bars faint, separators; a roll boundary thick with the roll's order and code (fix 8)
    const order: string[] = [];
    let rollEnd = -1e9; // (new frame: the end of the last roll name drawn)
    const names: [string, number][] = []; // (new frame — S4-68: the roll names drawn after the bars' lines, on the paper)
    const multi = new Set(d.bars.map((x) => x.roll_id)).size > 1;
    d.bars.forEach((b, j) => {
      if (!order.includes(b.roll_id)) order.push(b.roll_id);
      const a = xs(b.i0), e = xs(b.i1);
      if (e < 0 || a > W) return;
      if (b.ng) { ctx.fillStyle = pc('status-warn-wash', 'rgba(180,83,9,0.07)'); ctx.fillRect(a, 0, e - a, H); }
      const newRoll = j === 0 || d.bars[j - 1].roll_id !== b.roll_id;
      // new frame (review S3-39 ②): a bar line by the room between bars — under 8 px none, 8 ~ 24 px faint; a roll's edge always
      const room = e - a, rollEdge = newRoll && j > 0;
      if (!on || rollEdge || room >= 8) {
        ctx.fillStyle = rollEdge ? pc('chart-rule-strong', ink('#1C1F24')) : on && room < 24 ? pc('chart-rule-faint', '') : pc('chart-rule', ink('#D5DAE1'));
        const a0 = b.dn ? xs(b.d0!) : a; // (U-136: a bar with its dummies shown starts at them)
        ctx.fillRect(a0 - (rollEdge ? 1 : 0), 0, rollEdge ? 2.5 : 1, H);
      }
      if (newRoll && multi) {  // (new frame — S3-39 ③: in a row the roll name is a tick-size note; the head has the 14 px name)
        ctx.fillStyle = on ? pc('chart-tick', '') : pc('chart-label', ink('#1C1F24')); ctx.font = on ? pf('tick', '10px system-ui') : pf('label', 'bold 10px system-ui'); ctx.textBaseline = 'top';
        const rl = `R${order.length} ${rollCode(b.roll_id)}`, rx = Math.max(2, a + 4);
        // new frame: a roll name that would run into the one before is left out (14 px names — review S3-34)
        if (!on) ctx.fillText(rl, rx, 2);
        else if (rx > rollEnd + 8) { names.push([rl, rx]); rollEnd = rx + ctx.measureText(rl).width; }
      }
    });
    for (const [rl, rx] of names) { // (S4-68: the next bars' lines no longer run through the name)
      const tw = ctx.measureText(rl).width;
      ctx.fillStyle = pc('chart-paper', ink('#FFFFFF')); ctx.fillRect(rx - 2, 1, tw + 4, 12);
      ctx.fillStyle = pc('chart-tick', ''); ctx.fillText(rl, rx, 2);
    }
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip(); // (values outside a hand-made axis stay in the row — never over the strips below, prerelease RB6)
    // Datum per bar (dashed, ± SD band)
    if (datumOn) s.datum.forEach((dd) => {
      const b = d.bars[dd.bar];
      if (!b) return;
      const a = Math.max(0, xs(b.i0)), e = Math.min(W, xs(b.i1));
      if (e <= a) return;
      (['odd', 'even'] as const).forEach((p) => {
        const v = dd[p];
        if (v == null || (parity === 'odd' && p === 'even') || (parity === 'even' && p === 'odd')) return;
        if (dd.sd) { ctx.fillStyle = p === 'odd' ? pc('baro-parity-odd-wash', 'rgba(194,65,12,0.08)') : pc('baro-parity-even-wash', 'rgba(31,95,191,0.08)'); ctx.fillRect(a, ys(v + dd.sd), e - a, ys(v - dd.sd) - ys(v + dd.sd)); }
        ctx.strokeStyle = p === 'odd' ? pc('baro-parity-odd', ODD) : pc('baro-parity-even', EVEN); ctx.setLineDash([4, 3]); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(a, ys(v)); ctx.lineTo(e, ys(v)); ctx.stroke(); ctx.setLineDash([]);
      });
    });
    // R14 each bar's grade limits around its Datum: A a green band, B · C lines
    if (limits) d.bars.forEach((b, bi) => {
      const lm = s.axis === 'm' ? null : b.limits?.[s.axis]; // (a mode row has no grade limits)
      const dd = s.datum.find((x) => x.bar === bi);
      if (!lm || !dd) return;
      const a = Math.max(0, xs(b.i0)), e = Math.min(W, xs(b.i1));
      if (e <= a) return;
      (['odd', 'even'] as const).forEach((p) => {
        const v = dd[p];
        if (v == null || (parity === 'odd' && p === 'even') || (parity === 'even' && p === 'odd')) return;
        if (lm.A != null) { ctx.fillStyle = pc('baro-limit-a-wash', 'rgba(46,125,50,0.07)'); ctx.fillRect(a, ys(v + lm.A), e - a, ys(v - lm.A) - ys(v + lm.A)); }
        ([['B', pc('baro-limit-b', '#C9A800')], ['C', pc('baro-limit-c', '#F57C00')]] as const).forEach(([gk, col]) => {
          const w = lm[gk];
          if (w == null) return;
          ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.setLineDash([1, 2]);
          ctx.beginPath(); ctx.moveTo(a, ys(v + w)); ctx.lineTo(e, ys(v + w)); ctx.moveTo(a, ys(v - w)); ctx.lineTo(e, ys(v - w)); ctx.stroke(); ctx.setLineDash([]);
        });
      });
    });
    // RC6 8 · 8.1 the layer values (the shown values only — this parity, C5 · C6): points when a layer is ≥ 3 px wide, a line
    // (odd and even each their own, or every layer in order) when ≥ 1 px, else a faint min … max band per screen pixel —
    // never gone between two zooms; 숨김 draws none (the moving average apart)
    let thinned = 0;
    dots.current = [];
    if (drawKind === 'thin' || drawKind === 'thinline') {  // RC7 5-1: thinned points — per pixel column and parity its min and max
      (par === 'all' ? (['odd', 'even'] as const) : [par]).forEach((bp) => {
        const lo: number[] = [], hi: number[] = [], loAt: (number | null)[] = [], hiAt: (number | null)[] = [];
        const la = s[`lo_at_${bp}` as 'lo_at'], ha = s[`hi_at_${bp}` as 'hi_at']; // (B18: where each min / max lies — the dots are per parity)
        for (let k = 0; k < n; k++) {
          const c = columnValues(s, k, bp, d.layer_of.odd);
          if (!c) continue;
          const px = Math.round(xs(colOf(k)) / 2) * 2; // (a dot every 2 px: dots, not a band)
          if (px < -2 || px > W + 2) continue;
          if (lo[px] == null || c[0] < lo[px]) { lo[px] = c[0]; loAt[px] = la?.[k] ?? null; }
          if (hi[px] == null || c[1] > hi[px]) { hi[px] = c[1]; hiAt[px] = ha?.[k] ?? null; }
        }
        ctx.fillStyle = bp === 'even' ? pc('chart-dot-weak', 'rgba(75,85,99,0.65)') : pc('chart-dot-strong', 'rgba(55,65,81,0.85)');
        hi.forEach((h, px) => {
          if (h == null) return;
          const yt = ys(h), yb = ys(lo[px]);
          ctx.beginPath(); ctx.arc(px, yt, 1.4, 0, Math.PI * 2); ctx.fill(); thinned++;
          if (hiAt[px] != null) dots.current.push([px, yt, hiAt[px]!]);
          if (yb - yt > 2) { ctx.beginPath(); ctx.arc(px, yb, 1.4, 0, Math.PI * 2); ctx.fill(); thinned++; if (loAt[px] != null) dots.current.push([px, yb, loAt[px]!]); }
        });
      });
    }
    c.dataset.marks = drawKind; c.dataset.thinned = String(thinned);
    const top = dots.current.reduce<[number, number, number] | null>((b, t) => (!b || t[1] < b[1] ? t : b), null); // (the checks: the highest dot and its layer)
    c.dataset.topDot = top ? `${top[0].toFixed(1)},${top[1].toFixed(1)},${top[2]}` : ''; // (RC7 5-1 · 5-2: the dots drawn — the checks read them)
    if (thinned && !on) { ctx.save(); ctx.fillStyle = pc('chart-note', '#8A93A0'); ctx.font = pf('label', '10px system-ui, sans-serif'); ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillText('축소되어 점을 솎아 그림', W - 4, H - 3); ctx.restore(); }
    if (drawKind === 'line' || drawKind === 'both' || drawKind === 'thinline') {
      (joinAll && par === 'all' ? (['all'] as const) : (['odd', 'even'] as const)).forEach((p) => {
        if (p !== 'all' && par !== 'all' && p !== par) return;
        ctx.strokeStyle = p === 'even' ? pc('chart-line-weak', 'rgba(107,114,128,0.45)') : pc('chart-line-strong', 'rgba(75,85,99,0.7)'); ctx.lineWidth = 1;
        ctx.beginPath();
        let pen = false, lastBar = -1;
        for (let k = 0; k < n; k++) {
          if (p !== 'all' && (p === 'odd') !== !!d.layer_of.odd[k]) continue; // (the other parity: this line goes on over it)
          const c = columnValues(s, k, par, d.layer_of.odd), bar = d.layer_of.bar[k];
          if (!c || bar !== lastBar) { pen = false; lastBar = bar; if (!c) continue; } // a bar's end, a stitched piece, a camera off: the line breaks
          const x = xs(colOf(k)), y = ys(c[0]);
          if (pen) ctx.lineTo(x, y); else { ctx.moveTo(x, y); drawn.lineRuns[p]++; }
          pen = true; drawn.linePts[p]++; drawn.bars.add(bar);
          if (p !== 'all') { if ((p === 'odd') !== !!d.layer_of.odd[k]) drawn.linePar.add('mixed'); } else drawn.linePar.add(d.layer_of.odd[k] ? 'odd' : 'even');
        }
        ctx.stroke();
      });
    }
    // the moving average per parity (never across a bar: the server cut it)
    if (maOn) (['odd', 'even'] as const).forEach((p) => {
      if ((parity === 'odd' && p === 'even') || (parity === 'even' && p === 'odd')) return;
      ctx.strokeStyle = p === 'odd' ? pc('baro-parity-odd', ODD) : pc('baro-parity-even', EVEN); ctx.lineWidth = 1.8;
      ctx.beginPath();
      let pen = false, lastBar = -1;
      for (let k = 0; k < n; k++) {
        if (s.v && (p === 'odd') !== !!d.layer_of.odd[k]) continue; // (the other parity's layer: the line goes on over it)
        const v = maValue(s, k, p, d.layer_of.odd), bar = d.layer_of.bar[k];
        if (v == null || bar !== lastBar) { pen = false; lastBar = bar; if (v == null) continue; }
        const x = xs(colOf(k)), y = ys(v);
        if (pen) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        pen = true; if (x >= 0 && x <= W) drawn.maPts++;
      }
      ctx.stroke();
    });
    // U-183 B: the guides over the moving average, per parity as it (never across a bar) — shown only
    const gPts = { med: 0, flip: 0 };
    if (guide) (['odd', 'even'] as const).forEach((p) => {
      if ((parity === 'odd' && p === 'even') || (parity === 'even' && p === 'odd')) return;
      const line = (arr: (number | null)[], which: 'med' | 'flip') => {
        ctx.beginPath();
        let pen = false, lastBar = -1;
        for (let k = 0; k < n; k++) {
          if (s.v && (p === 'odd') !== !!d.layer_of.odd[k]) continue;
          const v = arr[k], bar = d.layer_of.bar[k];
          if (v == null || bar !== lastBar) { pen = false; lastBar = bar; if (v == null) continue; }
          const x = xs(colOf(k)), y = ys(v);
          if (pen) ctx.lineTo(x, y); else ctx.moveTo(x, y);
          pen = true; if (x >= 0 && x <= W) gPts[which]++;
        }
        ctx.stroke();
      };
      if (guide.med) { ctx.save(); ctx.strokeStyle = pc('chart-tick', ink('#5B6470')); ctx.lineWidth = 1.4; ctx.setLineDash([5, 3]); line(guide.g.med[p], 'med'); ctx.restore(); }
      if (guide.flip) { ctx.save(); ctx.strokeStyle = p === 'odd' ? pc('baro-parity-odd', ODD) : pc('baro-parity-even', EVEN); ctx.globalAlpha = 0.38; ctx.lineWidth = 1.8; line(guide.g.flip[p], 'flip'); ctx.restore(); }
    });
    // the points over the moving average: a layer's value is never hidden under it (bands and lines stay beneath it)
    if (drawKind === 'points' || drawKind === 'both') {
      for (let k = 0; k < n; k++) {
        const c = columnValues(s, k, par, d.layer_of.odd);
        if (!c) continue;
        ctx.fillStyle = d.layer_of.odd[k] ? pc('chart-dot-strong', 'rgba(55,65,81,0.85)') : pc('chart-dot-weak', 'rgba(75,85,99,0.65)');
        ctx.beginPath(); ctx.arc(xs(colOf(k)), ys(c[0]), 1.8, 0, Math.PI * 2); ctx.fill();
      }
    }
    // U-130 (5단계 차례 7 걸음 2): the pauses on the layer axis — a ▼ along the row's top at the pause's layer
    if (late && late.size) {
      const px: (number | null)[] = [];
      d.bars.forEach((b) => {
        for (const l of late.get(b.uid) ?? []) {
          if (!l.pause || b.l0 == null || b.l1 == null || l.layer < b.l0 || l.layer > b.l1) continue;
          px.push(xs(b.i0 + ((l.layer - b.l0) / Math.max(1, b.l1 - b.l0)) * Math.max(0, b.i1 - b.i0 - 1)));
        }
      });
      c.dataset.pauses = String(drawPauseMarks(ctx, px.map((x) => (x != null && x >= 0 && x <= W ? x : null)), pc('chart-event', '#7A4FD0')));
    } else c.dataset.pauses = '0';
    // 7-나 걸음 4 (§3-3 R4): the phenomena's places — an orange band along the row's foot (a ridge: a short mark), words in the tooltip
    { let nph = 0; ctx.save(); ctx.fillStyle = pc('status-warn', '#E07B1F');
      for (const m of ph) { const a = xs(m.a), e = xs(m.e); if (e < 0 || a > W) continue; const x0 = Math.max(0, a), x1 = Math.min(W, Math.max(e, a + 3)); ctx.fillRect(m.a === m.e ? x0 - 1.5 : x0, H - 4, m.a === m.e ? 3 : x1 - x0, 3); nph++; }
      ctx.restore(); c.dataset.ph = String(nph); }
    // U-136 (S5_U136_걸음0 §3): the dummy layers in their own columns — hollow points (the site's: a solid ring · estimated:
    // a dashed ring — not by colour alone), never joined, nothing computed from them; a dashed line where the product starts
    if (s.dv || s.dlo) {
      let nd = 0;
      ctx.strokeStyle = pc('chart-dot-strong', 'rgba(55,65,81,0.85)'); ctx.lineWidth = 1;
      for (let k = 0; k < n; k++) {
        const vs = s.dv ? [s.dv[k]] : [s.dlo?.[k] ?? null, s.dhi?.[k] ?? null];
        if (vs.every((v) => v == null)) continue;
        if (s.dv && par !== 'all' && (par === 'odd') !== !!d.layer_of.odd[k]) continue;
        const x = xs(colOf(k));
        if (x < -4 || x > W + 4) continue;
        ctx.setLineDash(d.bars[d.layer_of.bar[k]]?.dest ? [2, 2] : []);
        for (const v of vs) if (v != null) { ctx.beginPath(); ctx.arc(x, ys(v), 2.6, 0, Math.PI * 2); ctx.stroke(); nd++; }
      }
      ctx.strokeStyle = pc('chart-rule-strong', ink('#1C1F24')); ctx.setLineDash([3, 3]);
      d.bars.forEach((b) => { const x = b.dn ? xs(b.i0) : -1; if (x >= 0 && x <= W) { ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); ctx.stroke(); } });
      ctx.setLineDash([]);
      c.dataset.dummies = String(nd);
    } else c.dataset.dummies = '0';
    // S5-20 §2 ②: while the fit leaves the ends out, a value beyond the row is a small mark at its edge (▲ above · ▼ below)
    let edge = 0;
    if (fo.trim && !manual && drawKind !== 'hide') {
      ctx.fillStyle = pc('chart-note', '#8A93A0');
      const seen = new Set<string>();
      for (let k = 0; k < n; k++) {
        const c = columnValues(s, k, par, d.layer_of.odd);
        if (!c) continue;
        const x = Math.round(xs(colOf(k)));
        if (x < 0 || x > W) continue;
        for (const v of c) {
          const y = ys(v), up = y < 1, dn = y > H - 1;
          if (!up && !dn) continue;
          const key = `${x >> 1}${up ? 'u' : 'd'}`;
          if (seen.has(key)) continue;
          seen.add(key); edge++;
          ctx.beginPath();
          if (up) { ctx.moveTo(x, 1); ctx.lineTo(x - 3, 6); ctx.lineTo(x + 3, 6); } else { ctx.moveTo(x, H - 1); ctx.lineTo(x - 3, H - 6); ctx.lineTo(x + 3, H - 6); }
          ctx.fill();
        }
      }
    }
    c.dataset.edge = String(edge);
    // rc4 this camera's own segments (a thick line along the top, up red · down blue) and events (▼)
    if (cams) {
      const ax = s.axis === 'x' ? 'dx' : 'dy';
      d.bars.forEach((b) => {
        const c = cams.bars[b.uid];
        if (!c || b.l0 == null || b.l1 == null) return;
        const colOf2 = (L: number) => b.i0 + ((Math.max(b.l0!, Math.min(b.l1!, L)) - b.l0!) / Math.max(1, b.l1! - b.l0!)) * Math.max(0, b.i1 - b.i0 - 1);
        c.segments.filter((g) => g.cam === s.cam && g.axis === ax && g.k_end >= b.l0! && g.k_start <= b.l1!).forEach((g) => {
          ctx.fillStyle = (g.slope_um_per_100 ?? 0) >= 0 ? pc('chart-pos-soft', 'rgba(194,65,12,0.8)') : pc('chart-neg-soft', 'rgba(31,95,191,0.8)');
          const a = xs(colOf2(g.k_start)), e = xs(colOf2(g.k_end));
          ctx.fillRect(a, 1, Math.max(2, e - a), String(g.class).startsWith('weak') ? 2 : 4);
        });
        c.events.filter((ev) => ev.cam === s.cam && ev.axis === ax && ev.layer >= b.l0! && ev.layer <= b.l1! && layerShown(ev.layer)).forEach((ev) => {
          const x = xs(colOf2(ev.layer));
          ctx.fillStyle = pc('chart-event', '#7A4FD0');
          ctx.beginPath(); ctx.moveTo(x - 4, 6); ctx.lineTo(x + 4, 6); ctx.lineTo(x, 12); ctx.closePath(); ctx.fill();
        });
      });
    }
    // selection / drag / crosshair
    const sh = (a: number, b: number, col: string) => { ctx.fillStyle = col; ctx.fillRect(xs(a), 0, Math.max(1, xs(b) - xs(a)), H); };
    // (stage 4 step 5 — ARCH_05 6.8: the span and the chosen point are drawn on the marks canvas — drawMarks)
    if (drag && drag.mode !== 'pan') sh(Math.min(drag.a, drag.b), Math.max(drag.a, drag.b), drag.mode === 'zoom' ? pc('chart-drag-zoom', dragFill(drag)) : pc('chart-drag-select', dragFill(drag)));
    const corr = d.layer_of.corrected; // RC5 3: the columns whose 보정값 differs from the 측정값 — an orange tick at the bottom
    if (corr) { ctx.fillStyle = pc('status-warn', '#B45309'); corr.forEach((c, k) => { if (c) ctx.fillRect(xs(colOf(k)) - 0.5, H - 5, 2, 5); }); }
    ctx.restore();
    // R10 the per-bar summary rows: slope (µm/100층, sign colours) · Datum against the run's median · spread (SD)
    if (summary) {
      const datum = s.datum.map((x) => ({ bar: x.bar, v: x.odd != null && x.even != null ? (x.odd + x.even) / 2 : x.odd ?? x.even }));
      const dv = datum.map((x) => x.v).filter((v): v is number => v != null).sort((a, b) => a - b);
      const med = dv.length ? dv[Math.floor(dv.length / 2)] : 0;
      const rows: { name: string; vals: { bar: number; v: number | null }[]; signed: boolean }[] = [
        { name: '기울기', vals: s.slope.map((x) => ({ bar: x.bar, v: x.slope_um_per_100 })), signed: true },
        { name: 'Datum', vals: datum.map((x) => ({ bar: x.bar, v: x.v == null ? null : x.v - med })), signed: true },
        { name: '흔들림', vals: s.slope.map((x) => ({ bar: x.bar, v: x.sd })), signed: false },
      ];
      rows.forEach((row, j) => {
        const top = H + j * ROW_H, m = Math.max(1e-6, ...row.vals.map((x) => Math.abs(x.v ?? 0)));
        const base = row.signed ? top + ROW_H / 2 : top + ROW_H - 2;
        row.vals.forEach((x) => {
          const b = d.bars[x.bar];
          if (!b || x.v == null) return;
          const a = xs(b.i0), e = xs(b.i1), h = (x.v / m) * (row.signed ? ROW_H / 2 - 2 : ROW_H - 4);
          ctx.fillStyle = !row.signed ? pc('chart-mark-plain', '#7A8390') : x.v >= 0 ? pc('chart-pos', '#C2410C') : pc('chart-neg', '#1F5FBF');
          ctx.fillRect(a + 1, Math.min(base, base - h), Math.max(1, e - a - 2), Math.abs(h));
        });
        ctx.fillStyle = pc('chart-rule-faint', ink('#E5E7EB')); ctx.fillRect(0, top, W, 1); // (the row's name: in the label column, fix 11)
      });
    }
    const row = c.closest('[data-testid="fprun-chart"]');
    if (row) {
      row.setAttribute('data-line-runs', `${drawn.lineRuns.odd},${drawn.lineRuns.even},${drawn.lineRuns.all}`);
      row.setAttribute('data-line-pts', `${drawn.linePts.odd},${drawn.linePts.even},${drawn.linePts.all}`);
      row.setAttribute('data-line-bars', String(drawn.bars.size));
      row.setAttribute('data-line-mixed', drawn.linePar.has('mixed') ? '1' : '0');
      row.setAttribute('data-ma-pts', String(drawn.maPts));
      row.setAttribute('data-guide-pts', `${gPts.med},${gPts.flip}`); // (U-183 B)
    }
  }, [cvEpoch, W, H, s, d, xs, ys, n, step, parity, drag, summary, limits, cams, maOn, datumOn, drawKind, joinAll, pc, pf, late, ph, grid, lo, hi, guide]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { draw(); }, [draw]);
  // RC6 MULTIWINDOW 4.1 표시 겹: the pointer (this window's mouse or another window's — the same bar · layer) and the 재생
  // 위치, on their own canvas over the chart; redrawn from the pointer store once per frame, the chart under it never
  const ov = useRef<HTMLCanvasElement>(null);
  const barIx = useMemo(() => new Map(d.bars.map((b, i) => [b.uid, i])), [d]);
  const kOf = useCallback((uid: string | null, layer: number | null): [number, number] | null => {  // a bar · layer → its columns k (from … to)
    const bi = uid == null ? undefined : barIx.get(uid);
    if (bi == null) return null;
    const b = d.bars[bi];
    const ka = Math.max(0, Math.ceil((b.i0 - x0) / step)), kb = Math.min(n - 1, Math.floor((b.i1 - 1 - x0) / step));
    if (ka > kb) return null;
    if (layer == null) return [ka, kb];
    let k = ka;
    while (k < kb && (d.layer_of.layer[k + 1] ?? Infinity) <= layer) k++;
    return [k, k];
  }, [barIx, d, x0, step, n]);
  const drawMarks = useCallback(() => {
    const c = ov.current;
    if (!c) return;
    const r = canvasScale(W, H); // (하얘짐 A: an upper end — scale ≤ 2 · ≤ 16 M pixels)
    if (c.width !== Math.round(W * r) || c.height !== Math.round(H * r)) { c.width = Math.round(W * r); c.height = Math.round(H * r); c.style.width = `${W}px`; c.style.height = `${H}px`; }
    const ctx = c.getContext('2d')!;
    ctx.setTransform(r, 0, 0, r, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (sel) { ctx.fillStyle = pc('chart-select-wash-1', 'rgba(31,95,191,0.12)'); ctx.fillRect(xs(sel.a), 0, Math.max(1, xs(sel.b) - xs(sel.a)), H); } // (step 5: the span)
    if (pointCol != null) { ctx.fillStyle = pc('chart-select', '#1F5FBF'); for (let y = 0; y < H; y += 6) ctx.fillRect(xs(pointCol), y, 1.5, 3); } // the chosen point
    const p = Lr.current.getPointer();
    const at = kOf(p.uid, p.layer);
    if (at && p.layer == null) { ctx.fillStyle = pc('chart-hover-wash', ink('rgba(28,31,36,0.06)')); ctx.fillRect(xs(colOf(at[0])), 0, Math.max(1, xs(colOf(at[1])) - xs(colOf(at[0]))), H); } // a bar as a whole (2.2)
    else if (at) {
      const k = at[0];
      ctx.fillStyle = pc('chart-cursor', ink('#1C1F24')); ctx.fillRect(xs(colOf(k)), 0, 1, H);
      const v = valueAt(s, k, par, d.layer_of.odd);  // RC5 6.2: a line at the value's height and its number on the left
      if (v != null && ys(v) >= 0 && ys(v) <= H) {
        ctx.strokeStyle = pc('chart-cursor-dash', ink('rgba(28,31,36,0.55)')); ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, ys(v)); ctx.lineTo(W, ys(v)); ctx.stroke(); ctx.setLineDash([]);
        const t = fmt(v, 1);
        ctx.font = pf('tick', '10px system-ui'); const tw = ctx.measureText(t).width + 6;
        ctx.fillStyle = pc('chart-cursor', ink('#1C1F24')); ctx.fillRect(0, ys(v) - 7, tw, 14);
        ctx.fillStyle = pc('chart-cursor-text', ink('#FFFFFF')); ctx.textBaseline = 'middle'; ctx.fillText(t, 3, ys(v));
      }
    }
    const pl = p.play ? kOf(p.play.uid, p.play.layer) : null;  // the 재생 위치 (MULTIWINDOW 2.3 · 2.5): a solid line in the playhead colour, a white edge
    if (pl) {
      const x = xs(colOf(pl[0])); if (x >= -2 && x <= W + 2) { ctx.fillStyle = pc('chart-paper', ink('#FFFFFF')); ctx.fillRect(x - 2, 0, 4, H); ctx.fillStyle = pc('chart-playhead', PLAYHEAD); ctx.fillRect(x - 1, 0, 2, H); } // (off the view — the frame before a page turn — nothing: RB10)
      c.dataset.playX = `${Math.round(x)}/${W}`; // (10.1 #15: the line's x on the chart's width)
      ctx.beginPath(); ctx.moveTo(x - 5, 0); ctx.lineTo(x + 5, 0); ctx.lineTo(x, 7); ctx.closePath(); ctx.fill(); // (▼ the handle — RC6 ANIMATION 4.1)
    }
    c.dataset.play = pl && p.play ? `${p.play.uid}|${p.play.layer}` : '';
    if (!pl) c.dataset.playX = '';
    c.dataset.pointer = at ? `${p.uid}|${p.layer ?? ''}|${colOf(at[0])}` : ''; // (marks for the checks)
    c.dataset.drawn = String(Number(c.dataset.drawn ?? 0) + 1);
  }, [cvEpoch, W, H, kOf, xs, ys, s, par, d, pc, pf, sel, pointCol]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    drawMarks();
    let raf = 0;
    const off = Lr.current.subscribePointer(() => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; drawMarks(); }); });
    return () => { off(); if (raf) cancelAnimationFrame(raf); };
  }, [drawMarks]);
  const tip = L.w('baro.fprun.tip.vzoom', { key: keyName(), fit: L.w('baro.lbl.value_fit', {}, Lko('value_fit')) }, `Shift+휠 (이 줄 위) · 이름 위 ${keyName()}+휠 = 값 확대·축소 — 이 줄만 수동 · [${Lko('value_fit')}] = 자동으로`);
  return (
    <div className={`fprun-chart${lane ? ` lane-${lane}` : ''}${(s as TurnedSeries).turned ? ' fprun-turned' : ''}`} ref={navRef} data-testid={title ? 'fprun-comp' : 'fprun-chart'} data-key={`${s.cam}${s.axis}`} data-lane={lane ?? ''}
      data-turned={(s as TurnedSeries).turned ?? 0}
      data-first-v={(() => { const a = s.v ?? s.ma; const k = a.findIndex((x) => x != null); return k < 0 ? '' : `${k}|${a[k]!.toFixed(4)}`; })()}
      data-datum-first={s.datum[0]?.odd != null ? s.datum[0].odd.toFixed(4) : ''} /* (검토 S8-8 R-2: the checks read a value and the datum line as drawn) */
      data-limits={limits && s.axis !== 'm' && d.bars.some((b) => b.limits?.[s.axis as 'x' | 'y']) ? 1 : 0} data-yz={manual ? 'manual' : '1'}
      data-value-min={lo.toFixed(4)} data-value-max={hi.toFixed(4)} data-value-axis="vertical" data-parity={par}
      data-fit-min={fitted ? fitted.vis.min.toFixed(4) : ''} data-fit-max={fitted ? fitted.vis.max.toFixed(4) : ''} data-fit-n={fitted?.vis.n ?? 0}
      data-fit-mode={manual ? 'manual' : 'auto'} data-main-start={fitted?.vis.first != null ? colOf(fitted.vis.first) : ''} data-main-end={fitted?.vis.last != null ? colOf(fitted.vis.last) : ''}
      data-drawn={fitted?.vis.n ?? 0} data-drawn-kind={drawKind} data-px-layer={pxLayer.toFixed(2)}
      data-camsegs={cams ? d.bars.reduce((k, b) => k + (cams.bars[b.uid]?.segments.filter((g) => g.cam === s.cam && g.axis === (s.axis === 'x' ? 'dx' : 'dy')).length ?? 0)
        + (cams.bars[b.uid]?.events.filter((g) => g.cam === s.cam && g.axis === (s.axis === 'x' ? 'dx' : 'dy')).length ?? 0), 0) : ''}>
      <div ref={label} className="fprun-label small" data-testid="fprun-label" data-yz={manual ? 'manual' : '1'} title={tip}
        style={{ position: 'relative', height: H + (summary ? SUM_H : 0) }}><b>{title ?? (s.axis === 'm' ? rowNameW(L.w, s) : `${s.cam} ${s.axis === 'x' ? 'X · MD' : 'Y · CD'}`)}{(s as TurnedSeries).turned ? <span data-testid="fprun-turned-mark"> ⟳ {(s as TurnedSeries).turned}°</span> : null}{lane && <span className="lane-tag"> · {lane === 'odd' ? '홀' : '짝'}</span>}</b><span className="muted"> {fmt(lo, on && Math.abs(lo) >= 100 ? 0 : 1)}…{fmt(hi, on && Math.abs(hi) >= 100 ? 0 : 1)} µm</span>
          {manual && <button type="button" className="fprun-lock btn-icon" data-testid="fprun-lock" title={L.w('baro.fprun.tip.lock', { what: L.w('baro.lbl.value_manual', {}, '') }, `${Ltip('value_manual')} — 누르면 이 줄만 자동 값 맞춤으로`)} aria-label="이 줄을 자동 값 맞춤으로" onClick={() => setManual(null)}> 🔒</button>}
        {summary && SUM_NAMES.map((nm, j) => <span key={nm} className="fprun-rowname" data-testid="fprun-rowname" style={{ top: H + j * ROW_H + 3 }}>{L.w(`baro.fprun.sum.${SUM_KEYS[j]}`, {}, nm)}</span>)}</div>
      <canvas ref={ref} style={{ touchAction: 'none' }} /* (the pointer's look: useChartNav on the row) */
        onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); down.current = [e.clientX - r.left, e.clientY - r.top]; }}
        data-bar-x={JSON.stringify(d.bars.map((b) => [b.uid, Math.round(xs(b.i0) * 10) / 10]))} /* RC5 4: where this chart drew each bar (px from its left) */
        onMouseMove={(e) => {
          nav.onHover(colAtClient(e.clientX));
          if (Lr.current.hosted) { // (step 8 — hit · tip: what is under the pointer, in the frame's tooltip)
            const k = Math.round((colAtClient(e.clientX) - x0) / step), bi = d.layer_of.bar[k], v = bi != null ? valueAt(s, k, par, d.layer_of.odd) : null;
            const dmy = bi != null && d.layer_of.layer[k] < 0 ? d.bars[bi] : null; // (U-136: a dummy layer — its machine number, its value as written)
            if (dmy) { const dv = s.dv?.[k] ?? s.dlo?.[k] ?? null; Lr.current.tip([Lr.current.w(dmy.dest ? 'baro.fprun.tip.dummyEst' : 'baro.fprun.tip.dummy', { bar: dmy.label, layer: -d.layer_of.layer[k] }, ''), `${title ?? `${s.cam} ${s.axis === 'x' ? 'X' : 'Y'}`}${dv != null ? ` ${fmt(dv, 1)} µm` : ''}`], e.clientX, e.clientY); return; }
            const ll = bi != null && d.bars[bi] ? lateLine(late?.get(d.bars[bi].uid)?.find((x) => x.layer === d.layer_of.layer[k]), Lr.current.w) : null; // (U-130)
            Lr.current.tip(bi != null && d.bars[bi] ? [Lr.current.w('baro.fprun.tip.at', { bar: d.bars[bi].label, layer: lyr(Lr.current.hosted, d.layer_of.layer[k], d.bars[bi]), par: parW(Lr.current.w, !!d.layer_of.odd[k]) }, '') + (ll ? ` · ${ll}` : ''), `${title ?? (s.axis === 'm' ? rowNameW(Lr.current.w, s) : `${s.cam} ${s.axis === 'x' ? 'X' : 'Y'}`)}${v != null ? ` ${fmt(v, 1)} µm` : ''}`] : null, e.clientX, e.clientY); // (step 13: from keys)
          }
          const r = e.currentTarget.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
          const hit = y <= 14 ? camMarks.find((m) => m.ev && x >= m.a && x <= m.e) ?? camMarks.find((m) => !m.ev && y <= 6 && x >= m.a && x <= m.e)
            : y >= H - 8 ? ph.map((m) => ({ a: xs(m.a) - 3, e: Math.max(xs(m.e), xs(m.a) + 3) + 3, text: m.text })).find((m) => x >= m.a && x <= m.e) : undefined; // (R4: the band at the foot)
          if (!Lr.current.hosted) setMarkTip(hit ? { x, text: hit.text } : null);
          else if (hit) Lr.current.tip([hit.text], e.clientX, e.clientY); // (step 11 · S4-48: an event ▽ · a segment — the frame's tooltip, over the value's)
        }}
        onMouseLeave={() => { nav.onHover(null); setMarkTip(null); Lr.current.tip(null, 0, 0); }} />
      <canvas ref={ov} className="fprun-marks" data-testid="fprun-marks" style={{ position: 'absolute', left: AXIS_L, top: 0, pointerEvents: 'none' }} />
      {markTip && <div className="fp-tip small" data-testid="fprun-mark-tip" style={{ position: 'absolute', left: AXIS_L + Math.min(markTip.x + 10, W - 260), top: 16 }}>{markTip.text}</div>}
    </div>
  );
}

/** The values under the pointer (this window's or another's) — re-renders by itself, never the charts (MULTIWINDOW 4.1). */
function FprunInfo({ d, colInfo, charts, at, parity, hint, place }: { d: FpRun; colInfo: (c: number) => { k: number; bar: number; layer: number; odd: boolean } | null;
  charts: FpRunSeries[]; at?: (c: number) => number; parity: Parity; hint: ReactNode; place?: { eq: string; product: string | null; rolls: string[] } }) {
  const L = useWinLink();
  const key = useLinkPointer(L, (p) => `${p.uid ?? ''}§${p.layer ?? ''}`);
  const [uid, layer] = key.split('§');
  const bi = uid ? d.bars.findIndex((b) => b.uid === uid) : -1;
  let col: number | null = null;
  if (bi >= 0 && layer !== '') {
    const b = d.bars[bi], x0 = d.window[0], step = d.step, L = Number(layer);
    let k = Math.max(0, Math.ceil((b.i0 - x0) / step));
    const kb = Math.min(d.layer_of.layer.length - 1, Math.floor((b.i1 - 1 - x0) / step));
    if (k <= kb) { while (k < kb && (d.layer_of.layer[k + 1] ?? Infinity) <= L) k++; col = x0 + k * step; }
  }
  const txt = col != null ? info(d, col, colInfo, charts, at, parity) : '';
  const cut = txt.indexOf(' — ');
  // (always mounted: its small table is asked for once, not on every entry of the mouse)
  return <div className="small" data-testid="fprun-info" style={{ minHeight: 18 }}>{place
    ? <span data-testid={col != null ? 'fprun-values' : undefined}><PositionLine eq={place.eq} product={place.product} rolls={place.rolls} empty={hint}
      head={() => (col == null ? null : cut >= 0 ? txt.slice(0, cut) : txt)} tail={col != null && cut >= 0 ? () => txt.slice(cut + 3) : undefined} /></span>
    : col != null ? <span data-testid="fprun-values">{txt}</span> : hint}</div>;
}

const dragFill = (g: DragShown) => (g.mode === 'zoom' ? 'rgba(122,79,208,0.15)' : 'rgba(31,95,191,0.15)');

function exportPng(root: HTMLElement | null, eq: string, paper?: string) { // (S4-25: a 2판 window gives its theme's paper)
  if (!root) return;
  const cs = [...root.querySelectorAll('canvas')] as HTMLCanvasElement[];
  const w = Math.max(...cs.map((c) => c.width)), h = cs.reduce((a, c) => a + c.height, 0);
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = paper ?? ink('#fff'); ctx.fillRect(0, 0, w, h);
  let y = 0;
  cs.forEach((c) => { ctx.drawImage(c, 0, y); y += c.height; });
  const a = document.createElement('a'); a.download = `FP_run_${eq}.png`; a.href = out.toDataURL('image/png'); a.click();
}

/** RC6 3 ④ 범위 직접 입력…: a row's value axis by numbers (that row 수동). */
function RangeEdit({ at, cur, onDone }: { at: { name: string; x: number; y: number }; cur: [number, number] | null; onDone: (v: [number, number] | null) => void }) {
  const [lo, setLo] = useState(cur ? String(+cur[0].toFixed(3)) : '');
  const [hi, setHi] = useState(cur ? String(+cur[1].toFixed(3)) : '');
  const a = Number(lo), b = Number(hi), ok = lo !== '' && hi !== '' && Number.isFinite(a) && Number.isFinite(b) && b > a;
  return (
    <div className="panel ctx-menu small" role="dialog" aria-label={`${at.name} 값 축 범위`} data-testid="fprun-range-edit"
      style={{ position: 'fixed', left: Math.min(at.x, window.innerWidth - 300), top: Math.min(at.y, window.innerHeight - 90), zIndex: 1000 }}>
      <div className="ctx-head">{at.name} 값 축 — 범위 직접 입력</div>
      <div className="ctx-range">
        <input className="input sm" style={{ width: 80 }} type="number" aria-label="최소" data-testid="fprun-range-lo" value={lo} autoFocus onChange={(e) => setLo(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && ok) onDone([a, b]); if (e.key === 'Escape') onDone(null); }} />
        ~
        <input className="input sm" style={{ width: 80 }} type="number" aria-label="최대" data-testid="fprun-range-hi" value={hi} onChange={(e) => setHi(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && ok) onDone([a, b]); if (e.key === 'Escape') onDone(null); }} /> µm
        <button type="button" className="btn sm primary" disabled={!ok} data-testid="fprun-range-ok" onClick={() => onDone([a, b])}>적용</button>
        <button type="button" className="btn sm" onClick={() => onDone(null)}>취소</button>
      </div>
    </div>
  );
}

