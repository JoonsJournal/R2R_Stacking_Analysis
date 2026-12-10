// 5단계 차례 3-가 걸음 4 (S5_차례3가_걸음0_매트릭스.md): the roll matrix in a 2판 window — rc8's MatrixPanel (props only) given
// the model's matrix (the frame's store asks it — the cards' very question when the index · columns are the same), the
// rolls and bar picked as its marks (rc8's 둘레: the model's other rolls stay), the row order (행 정렬 · 고른 롤만), the
// overlay · cell display · colour range · dim from the options. A row head or a cell picks that roll · bar (the frame's
// pick — the window does not decide what a click does); modifiers · the region · the pointer are step 6.
import { OptCarryLine, useOptCarry } from './optCarry';
import { memo, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { periodOf, withPeriod } from './period';
import { useAsync } from '../hooks';
import type { RollMatrix } from '../api';
import { useWindowHandlers } from '../core/app/handlers';
import { CellSay, onTopCount } from '../core/frame';
import { CellLegend, Legend } from '../views/roll/Cards';
import { t } from '../core/terms';
import { color, theme } from '../core/style/theme';
import { useResult, type Question } from '../core/results';
import { marksQuestion, type RollMarks } from './eqview/timelineMarks';
import { PH_B } from './eqgridOptions';
import { keyOf, type TargetRef } from '../core/targets/types';
import type { BodyProps } from '../core/windows/kind';
import type { Pointer } from '../lib/link';
import { WinHostContext, type WinHost } from '../lib/winStore';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { limitsFor, scaleFor } from '../lib/matrixColor';
import type { RangeMode } from '../lib/analysisSettings';
import MatrixPanel from '../views/roll/MatrixPanel';
import PeriodFilter from '../views/roll/PeriodFilter';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import { periodLine, PERIOD_CLEAR } from './periodLine';
import { baroTree } from './treeRef';
import { bandsOf, joinedHist, type Band, type BandOrder, type Bands } from './matrixBands';
import { GRADE_COLORS, GRADES } from '../lib/grade';
import './oldParts.css';
import { REP } from './rep';
import { rollMark } from './explorer';
import { setCarry, TAB_OF } from './carry';
import { useCanvasEpoch } from '../lib/canvasKeep';

/** rc8's matrix literals → the theme's chart names (걸음 12). */
const MX_INK: Record<string, string> = {
  '#1C1F24': 'chart-label', '#5B6470': 'chart-tick', '#6B7280': 'chart-mark-muted', '#FFFFFF': 'chart-paper', '#D9DCE1': 'chart-rule',
  '#9AA3AF': 'chart-rule-strong', '#1F5FBF': 'chart-select', '#174A97': 'chart-select', '#6B3FA0': 'chart-event', 'RGBA(31,95,191,0.08)': 'chart-select-wash-1',
};

/** 3-나 걸음 3: what a band of a mixed pick gets from the window (none: the one model — the window's whole body, as 3-가). */
export type BandCtx = {
  model: TargetRef; marks: TargetRef[]; axisMax?: number; scale?: ReturnType<typeof scaleFor>; compact: boolean; maxH: number;
  onM: (id: string, m: RollMatrix | null) => void; apis: Map<string, BandApi>; onUse: (id: string) => void;
  /** 걸음 4: this band takes the arrow keys (it holds the current bar) · ↑ ↓ past its rows go to the next band. */
  keys: boolean; onEdge: (id: string, dir: 1 | -1, x: number) => void;
  /** 걸음 5: the window under 720 px (S5-5 ⑦) · the rows' height (31 ~ 200 rolls: short — note 4.2). */
  narrow: boolean; rowPx?: number;
};
const NARROW_PX = 720; // (review S5-6: 1366 with two windows = 565 inside · 1920 with two = 822 outside)
type BandApi = { fit: () => void; clearRegion: () => void; enter: (dir: 1 | -1, x: number) => void };

/** One model's matrix: the window's body (3-가), or a band of a mixed pick (3-나 — `band`). */
function OneMatrix({ resolved, opt, setOpt, win, pick, view, fence, setFence, menu, tip, look, report, band }: BodyProps & { band?: BandCtx }) {
  const th = theme();
  const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: 'new' }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const settings = useOldSettings(); // (rc8's limits · the quality cut)
  const wordsHost = useMemo<WinHost>(() => ({ w: (k, sl) => t(k, sl), layers: true }), []); // (U-133: the machine's layer numbers)
  // 걸음 12 (as the FP bodies' 12-가 — S4-24 §2): rc8's canvas neutrals by the theme's names · its fonts the frame's 12 px
  // (the colours with a meaning — grades · the index's scale · causes · shapes — stay rc8's)
  const mxPaint = useMemo(() => ({
    ink: (c: string) => { const n = MX_INK[c.replace(/\s/g, '').toUpperCase()]; return n ? color(n) : c; },
    font: (f: string) => `${/^bold /.test(f) ? 'bold ' : ''}12px ${/monospace/.test(f) ? 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' : "Pretendard, 'Malgun Gothic', sans-serif"}`,
  }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const u = band ? null : resolved.units[0];
  const model = band ? band.model : u?.ref.kind === 'product' ? u.ref : null;
  const marks = band ? band.marks : u?.marks ?? [];
  // (the rolls · bar picked are marks; a roll · bar made the current one inside the model — a click here or in the explorer:
  //  ARCH_02's rule — is drawn as chosen too)
  const cur0 = resolved.cur.ref; // (a band: the current one only when it is inside its model)
  const cur = band && cur0 && !cur0.id.startsWith(`${band.model.id}|`) ? null : cur0;
  const picked = useMemo(() => {
    const rs = marks.filter((x) => x.kind === 'roll').map((x) => x.id.split('|').slice(2).join('|'));
    return rs.length ? rs : cur?.kind === 'roll' ? [cur.id.split('|').slice(2).join('|')] : [];
  }, [resolved.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const selUid = marks.find((x) => x.kind === 'bar')?.id ?? (cur?.kind === 'bar' ? cur.id : null);
  const metric = (opt.metric as string) ?? 'final_grade', col = (opt.col as string) ?? 'bar';
  const target = model ? `ok|whole|${keyOf(model)}[]` : '';
  // 걸음 7 (review S5-3 · NOTE_1125 6): the period is the group's view — the cards · this matrix (later 풀링) ask in it
  const period = periodOf(fence);
  const q = useMemo<Question | null>(() => (model ? { what: 'matrix', root: model.root, target, opt: { metric, col_mode: col, ...(period?.from ? { from: period.from } : {}), ...(period?.to ? { to: period.to } : {}) } } : null), [target, metric, col, period?.from, period?.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = useResult(band ? `${win}~${band.model.id}` : win, q, 'sum'); // (a band: its own question — 3-나)
  // (7단계 차례 7 걸음 2 · R6 — 겹치기 '현상': the phenomenon's roll marks (the timeline's question · the map's rule) — a ● at a
  //  row's head where it came out · 'k / n' (or 'a / b' while the labels are read) on the head's notes; none seen: no mark)
  const ph = opt.overlay === 'ph' ? (PH_B.includes(String(opt.markPh)) ? String(opt.markPh) : 'settle') : null;
  const [eq0, prod0] = model ? model.id.split('|') : ['', ''];
  const mq = useMemo(() => (model && ph ? marksQuestion(model.root, `${target}|${ph}`, fence, [eq0], ph) : null), [target, ph, fence, eq0]); // eslint-disable-line react-hooks/exhaustive-deps
  const mr = useResult(`${band ? `${win}~${band.model.id}` : win}~marks`, mq, 'sum');
  const rm = ph ? ((mr.cell?.data ?? null) as RollMarks | null) : null;
  const rowMarks = useMemo(() => (rm ? Object.fromEntries(rm.rolls.filter((x) => x.eq === eq0 && x.product === prod0).map((x) => [x.roll, x.state])) : undefined), [rm, eq0, prod0]);
  // (잇기 대조표 R3: a row marked by the phenomenon shown — pressed or its menu opened: that meaning carried to the cause analysis, as a map cell's)
  const carryRow = (roll: string) => { if (model && ph && ph in TAB_OF && rowMarks?.[roll] === 'hit') setCarry({ root: model.root, eq: eq0, model: prod0, fam: ph, tab: TAB_OF[ph], rolls: [roll], from: 'map' }); };
  const markLine = useMemo(() => { if (!ph || !rowMarks) return null; const v = Object.values(rowMarks), read = v.filter((s) => s !== 'pending').length;
    return read < v.length ? t('baro.matrix.ph.reading', { ph: t(`baro.eqmap.ph.${ph}`), a: read, b: v.length })
      : t('baro.matrix.ph.line', { ph: t(`baro.eqmap.ph.${ph}`), k: v.filter((s) => s === 'hit').length, n: v.filter((s) => s === 'hit' || s === 'none').length }); }, [ph, rowMarks]);
  const m0 = (r.cell?.data ?? null) as RollMatrix | null;
  // (만약 보기 ⑤ — 걸음 0 §3 ⑤: opened from 만약 보기 with its result's key — the grade cells coloured now · assumed · only the
  //  changed (the rest faint), no new drawing; the label said on the line above)
  const [asKey, asView] = String(opt.assume ?? '').split('|');
  const [asBars] = useAsync(() => (asKey && model ? fetch(`/api/assume/bars?dataset=${encodeURIComponent(model.root)}&key=${encodeURIComponent(asKey)}`).then((x) => (x.ok ? x.json() : { bars: null })).catch(() => ({ bars: null })) as Promise<{ bars: Record<string, [string | null, string | null]> | null; label?: string }> : Promise.resolve(null)), [asKey, model?.root]);
  const as = useMemo(() => {
    if (!m0 || !asBars?.bars || m0.kind !== 'grade' || !m0.cells.final_grade) return null;
    const b = asBars.bars, rank = (g: string | null) => (g ? 'ABCDE'.indexOf(g) : -1);
    let up = 0, down = 0;
    const fg = m0.cells.uid.map((u, i) => {
      const x = b[u], now = m0.cells.final_grade![i];
      if (!x) return asView === 'changed' ? null : now;
      const changed = x[0] !== x[1];
      if (changed && rank(x[1]) < rank(x[0])) up++; else if (changed) down++;
      return asView === 'now' ? now : asView === 'as' ? (x[1] as typeof now) : changed ? (x[1] as typeof now) : null;
    });
    const arrow = m0.cells.uid.map((u) => { const x = b[u]; return x && x[0] !== x[1] ? (rank(x[1]) < rank(x[0]) ? 1 : -1) : 0; }); // (검토 S7-152a §1-5: ▲ ▼ on the cells the assumption changes)
    return { m: { ...m0, cells: { ...m0.cells, final_grade: fg } } as RollMatrix, up, down, label: asBars.label ?? '', arrow };
  }, [m0, asBars, asView]);
  const m = as?.m ?? m0;
  // (rc6 걸음 4 · 걸음 0 §4-3: ★ ◆ ◇ on the row heads — the same marks as the explorer's (rollMark · the kept rep answer))
  const repMarks = REP.on && model && m ? Object.fromEntries(m.rows.map((r) => [r.roll_id, rollMark({ root: model.root, kind: 'roll', id: `${model.id}|${r.roll_id}` })]).filter((x): x is [string, { sym: string; tip: string }] => !!x[1])) : undefined;
  // (12/8 matrix_window: the scale reads the analysis settings — asked only once they are in; a reload drew the window's
  //  fence when the answer came before /settings)
  const own = useMemo(() => (m && settings.k === 'ready' ? scaleFor(m, ((opt.range as RangeMode) ?? 'auto')) : null), [m, opt.range, settings.k]);
  const scale = band?.scale ?? own; // (3-나: the bands' one scale)
  useEffect(() => { band?.onM(band.model.id, m); }, [m]); // eslint-disable-line react-hooks/exhaustive-deps
  const lim = m && settings.k === 'ready' ? limitsFor(m.metric) : null;
  useEffect(() => { if (m) publishLegend(win, { m, scale, lim }); }, [win, m, scale, lim]); // (rc5 #6: the '결과' tab's legend — the bands share one scale)
  const order = useMemo(() => {
    if (!m) return [];
    let idx = m.rows.map((_, i) => i);
    if (opt.onlySel && picked.length) idx = idx.filter((i) => picked.includes(m.rows[i].roll_id));
    if (opt.sort !== 'mean') return idx;
    const key = (i: number) => { const v = m.rows[i].mean; return v == null ? -Infinity : m.kind === 'diverging' ? Math.abs(v) : m.lower_is_worse ? -v : v; };
    return idx.sort((a, b) => key(b) - key(a));
  }, [m, opt.sort, opt.onlySel, picked]);
  // (the window's height is the matrix's — rc8's divider is the window's size here)
  const box = useRef<HTMLDivElement | null>(null);
  const [h, setH] = useState(480);
  const [bw, setBw] = useState(1000); // (걸음 5: the window's width — narrow under 720 px)
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); setH(Math.max(160, Math.floor(r.height) - 96)); setBw(Math.floor(r.width)); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [settings.k]);
  // 걸음 6 (ARCH_05 6.9 ④ — the channels through the window): the pointer is the group's signal (`ptr` — never kept; the
  // matrix draws another window's as its hovered cell, the body not drawn again) · the region (dragged cells) is the
  // window's own — its count said on the body (its menu "이 bar 들을 고름" is step 9)
  const viewR = useRef(view); viewR.current = view;
  const pointer = useMemo(() => ({
    set: (uid: string | null) => viewR.current.live('ptr', { uid, layer: null, from: win, play: null } satisfies Pointer, 'ptr'),
    sub: (f: (uid: string | null) => void) => viewR.current.sub('ptr', () => { const p = viewR.current.get('ptr') as Pointer | undefined; if (p && p.from !== win) f(p.uid ?? null); }),
  }), [win]);
  const [region, setRegion] = useState<number[] | null>(null);
  // 걸음 9: what the window's commands ask of the drawing (by id — the frame's useWindowHandlers)
  const api = useRef<{ fit: () => void; clearRegion: () => void } | null>(null);
  const handlers = useRef<Record<string, () => boolean | void>>({});
  handlers.current = { 'matrix.full': () => { api.current?.fit(); }, 'matrix.regionClear': () => { api.current?.clearRegion(); },
    ...(period ? { 'matrix.periodClear': () => { setFence(withPeriod(fence, null)); }, 'period.clear': () => { setFence(withPeriod(fence, null)); } } : {}) };
  // (review S5-4 ④: the period on the head · × lets it go)
  const pLine = periodLine(period);
  useEffect(() => { if (!band) report?.({ line: pLine, lineClear: pLine ? PERIOD_CLEAR : null, notes: markLine ? [{ id: 'ph', text: markLine }] : [] }); }, [pLine, markLine]); // eslint-disable-line react-hooks/exhaustive-deps
  useWindowHandlers(band ? `${win}~${band.model.id}` : win, handlers); // (a band: the window's handlers are the bands' — MatrixBody)
  // (걸음 4: ↑ ↓ coming from the band above · below — the cell at the same column of this band's first · last row)
  const enterR = useRef((dir: 1 | -1, x: number) => { void dir; void x; });
  enterR.current = (dir, x) => {
    if (!m || !model || !order.length) return;
    const row = order[dir > 0 ? 0 : order.length - 1];
    const cs = m.cells.uid.map((_, i) => i).filter((i) => m.cells.row[i] === row && !(m.cells.flags[i] & 1)).sort((a, b) => m.cells.x0[a] - m.cells.x0[b]);
    const at = cs.find((i) => m.cells.x0[i] <= x && x < m.cells.x1[i]) ?? cs[cs.length - 1];
    if (at != null) pick(barAt(m, at), {});
  };
  useEffect(() => { if (!band) return undefined; const id = band.model.id; const a: BandApi = { fit: () => api.current?.fit(), clearRegion: () => api.current?.clearRegion(), enter: (d, x) => enterR.current(d, x) }; band.apis.set(id, a); return () => { band.apis.delete(id); }; }, [band?.model.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const eqp = model ? model.id.split('|') : ['', ''];
  const rollRef = (rollId: string): TargetRef => ({ root: model!.root, kind: 'roll', id: `${eqp[0]}|${eqp[1]}|${rollId}` });
  // a cell's bar, placed under its roll in the tree first (the matrix knows it — the frame then sees the bar inside the
  // set's model even before the roll's bars are read: 3-나 걸음 4 · the 3-가 click kept the set only for rolls read)
  const barAt = (mm: RollMatrix, i: number): TargetRef => {
    const ref: TargetRef = { root: model!.root, kind: 'bar', id: mm.cells.uid[i] };
    baroTree()?.place(ref, rollRef(mm.rows[mm.cells.row[i]].roll_id));
    return ref;
  };
  // the tree reads the current bar's roll (as the FP run chart's link): a bar chosen here — or kept from before a reload —
  // is then known to the frame (its path), so the windows following the group resolve it (step 14: 롤 요약 waited for good)
  const selRow = m && selUid ? m.cells.row[m.cells.uid.indexOf(selUid)] : undefined;
  const selRoll = selRow != null && m ? m.rows[selRow]?.roll_id ?? null : null;
  useEffect(() => { const tree = baroTree(); if (tree && selRoll && model) tree.loadOf(rollRef(selRoll)); }, [selRoll, model?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div ref={box} className={band ? 'baro-matrix-band' : 'baro-matrix-body baro-old'} data-testid={band ? 'matrix-band' : 'matrix-body'} data-model={model?.id}
      onPointerDown={band ? () => band.onUse(band.model.id) : undefined}
      data-axis={band?.axisMax} data-compact={band ? (band.compact ? '1' : '0') : undefined} data-narrow={(band ? band.narrow : bw < NARROW_PX) ? '1' : '0'} data-ds={model?.root} data-rolls={picked.join(',')} data-sel={selUid ?? ''} data-nrows={m ? order.length : 0} data-region={region?.length ?? 0}
      style={band ? { position: 'relative' } : { position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {m && (
        <PaintProvider value={paint}><WinHostContext.Provider value={wordsHost}>{/* (걸음 13: the words from the terms) */}
          {/* (rc8's period bar — the bars per hour, dragged to choose: the group's period · a plain press does not clear it) */}
          {!band && <PeriodFilter m={m} from={period?.from ?? null} to={period?.to ?? null} clickClears={false}
            onChange={(f, t) => setFence(withPeriod(fence, f || t ? { from: f, to: t } : null))} />}
          {asKey && <div className="row small" data-testid="mx-assume" data-view={asView} data-up={as?.up ?? 0} data-down={as?.down ?? 0} style={{ gap: 6, alignItems: 'center', margin: '2px 0 4px' }}>
            {(['now', 'as', 'changed'] as const).map((v) => <button key={v} type="button" className={`core-btn t-body${asView === v ? ' on' : ''}`} aria-pressed={asView === v} data-testid={`mx-assume-${v}`} onClick={() => setOpt('assume', `${asKey}|${v}`)}>{t(`baro.mx.as.${v}`)}</button>)}
            {as ? <span style={{ color: 'var(--status-warn)' }}>{t('baro.mx.as.line', { label: as.label, n: as.up + as.down, up: as.up, down: as.down })}</span>
              : asBars && !asBars.bars ? <span className="muted">{t('baro.mx.as.gone')}</span> : null}
            <button type="button" className="core-btn t-body" data-testid="mx-assume-drop" onClick={() => setOpt('assume', '')}>{t('baro.mx.as.drop')}</button>
          </div>}
          <MatrixPanel m={m} scale={scale} dim={opt.dim !== false} lim={lim} order={order} selectedRolls={picked} editMode={false} cellArrow={as && asView !== 'now' ? as.arrow : null}
            cellMode={(opt.cell as 'final' | 'band') ?? 'final'} causeOverlay={opt.overlay === 'factor'} rowMarks={rowMarks} repMarks={repMarks} maxH={band ? band.maxH : h} selUid={selUid}
            axisMax={band?.axisMax} rowPx={band?.rowPx} compact={band?.compact ?? false} narrow={band ? band.narrow : bw < NARROW_PX} keysActive={band?.keys} onEdge={band ? (d, x) => band.onEdge(band.model.id, d, x) : undefined}
            onRowHeader={(row, k) => { if (model) { pick(rollRef(m.rows[row].roll_id), { ctrl: k?.ctrl, shift: k?.shift }); if (!k?.ctrl && !k?.shift) carryRow(m.rows[row].roll_id); } }}
            onCell={(i, k) => { if (model) pick(barAt(m, i), { ctrl: k?.ctrl, shift: k?.shift }); }}
            onSelect={(r) => setRegion(r ? r.cells : null)} pointer={pointer}
            onTip={tip} onDouble={(i) => { if (model) look(barAt(m, i)); }} // (걸음 8: the frame's tooltip · the detail pane — U-43)
            inFrame paint={mxPaint} blocked={() => onTopCount() > 0} api={api} onContext={(at, x, y) => { // (걸음 9: the place's quick menu — NOTE_1125 8.5)
              if (!model) return;
              const bar = (i: number): TargetRef => barAt(m, i);
              if (at.cell != null && region?.includes(at.cell)) menu({ place: 'region', ref: bar(at.cell), refs: region.map(bar), head: t('baro.matrix.at.region', { n: region.length }) }, x, y);
              else if (at.cell != null) menu({ place: 'cell', ref: bar(at.cell) }, x, y);
              else if (at.row != null) { carryRow(m.rows[at.row].roll_id); menu({ place: 'row', ref: rollRef(m.rows[at.row].roll_id) }, x, y); }
              else if (at.cells) menu({ place: 'col', refs: at.cells.map(bar), head: t('baro.matrix.at.col', { n: at.cells.length }) }, x, y);
              else menu({ place: 'empty', head: t('baro.kind.rollmatrix') }, x, y);
            }} />
        </WinHostContext.Provider></PaintProvider>
      )}
      <CellSay cell={r.cell} start={r.start} leave={r.leave} />
    </div>
  );
}

// ── 3-나 걸음 3 (S5_차례3나_걸음0_묶음띠.md §2 · §3 — 안 A · review S5-6 §3): a mixed pick on one sheet — a band per
// (equipment, model), each rc8's matrix (the same column extent · one colour scale), its head one line, folded bands one
// strip of the rolls' layer-grade shares (the explorer's — no question), open bands asked when they come into view.
const BAND_OPEN_ALL = 200; // (≤ 200 rolls: every band open; above: folded — the pressed ones open, note 4.2)
const BAND_ROW = 24, BAND_AXIS = 34, BAND_MAX_H = 480;
const BAND_SHORT = 30, BAND_ROW_SHORT = 10; // (more than 30 rolls open: rows of 10 px — note 4.2)

/** rc5 #6 (S9f 2 · RC8 대조 §5 롤 1): the colour legend · the cell legend in the detail pane's '결과' — the body's matrix and scale
 *  shared in this page (nothing asked again · never sent out). */
type LegendData = { m: RollMatrix; scale: ReturnType<typeof scaleFor> | null; lim: ReturnType<typeof limitsFor> | null };
const legends = new Map<string, LegendData>(), heardL = new Map<string, Set<() => void>>();
const publishLegend = (win: string, d: LegendData) => { legends.set(win, d); heardL.get(win)?.forEach((f) => f()); };
/** 밤 12/3 가름 · matrix_words: the legends in '결과' are outside the window's host — a host with the terms' words only, so
 *  rc8's legends speak the terms here (the old frame keeps its own words). */
const WORDS_ONLY: WinHost = { w: (key, slots) => t(key, slots) };
export function MatrixLegendPart(p: BodyProps) {
  const d = useSyncExternalStore((f) => { if (!heardL.has(p.win)) heardL.set(p.win, new Set()); heardL.get(p.win)!.add(f); return () => { heardL.get(p.win)?.delete(f); }; }, () => legends.get(p.win) ?? null);
  if (!d) return null;
  return (
    <WinHostContext.Provider value={WORDS_ONLY}><div className="baro-old" data-testid="matrix-legend-part" style={{ padding: '0 12px', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Legend m={d.m} scale={d.scale} lim={d.lim} />
      <CellLegend m={d.m} />
    </div></WinHostContext.Provider>
  );
}

export function MatrixBody(props: BodyProps) {
  const tree = baroTree();
  const [tv, setTv] = useState(0);
  useEffect(() => (tree ? tree.subscribe(() => setTv((x) => x + 1)) : undefined), [tree]);
  const order = (props.opt.group as BandOrder | undefined) ?? 'eq';
  const b = useMemo(() => bandsOf(props.resolved.units, (r) => tree?.describe(r).count, order), [props.resolved.key, tv, order]); // eslint-disable-line react-hooks/exhaustive-deps
  const oc = useOptCarry('rollmatrix', props.opt, props.setOpt); // (검토 S7-152a §1-3: the metric · phenomenon of the window it was opened from)
  return (<>
    {b.bands.length + b.left.bands <= 1 ? <OneMatrix {...props} /> : <MatrixBands {...props} b={b} tv={tv} />}
    {oc && <div style={{ position: 'absolute', top: 2, right: 8, zIndex: 3, background: 'var(--surface-1, #fff)', border: '1px solid var(--stroke-2, #ccc)', borderRadius: 4 }}><OptCarryLine oc={oc} testid="matrix-carried" /></div>}
  </>);
}

type Scale = NonNullable<ReturnType<typeof scaleFor>>;
const span = (xs: ([number, number] | null)[]): [number, number] | null => {
  const ok = xs.filter((x): x is [number, number] => !!x);
  return ok.length ? ok.reduce<[number, number]>((r, x) => [Math.min(r[0], x[0]), Math.max(r[1], x[1])], [Infinity, -Infinity]) : null; // (no spread — K-1)
};

function MatrixBands(props: BodyProps & { b: Bands; tv: number }) {
  const { b, opt, win, report, resolved, tv, fence, setFence } = props;
  // (7단계 차례 7 걸음 2 · R6 · NOW 12/1: 겹치기 '현상' — each band's head says 'k / n' of its rolls, folded too: one question
  //  for the bands' equipment, read per band)
  const ph = opt.overlay === 'ph' ? (PH_B.includes(String(opt.markPh)) ? String(opt.markPh) : 'settle') : null;
  const root0 = b.bands[0]?.model.root ?? '';
  const eqs = useMemo(() => [...new Set(b.bands.map((x) => x.eq))], [b]);
  const bq = useMemo(() => (root0 && ph ? marksQuestion(root0, `${resolved.key}|${ph}`, fence, eqs, ph) : null), [root0, ph, resolved.key, fence, eqs]);
  const br = useResult(`${win}~bandmarks`, bq, 'sum');
  const bm = ph ? ((br.cell?.data ?? null) as RollMarks | null) : null;
  const bandLine = (x: Band): string | null => { if (!ph || !bm) return null; const v = bm.rolls.filter((r) => r.eq === x.eq && r.product === x.product).map((r) => r.state);
    const read = v.filter((st) => st !== 'pending').length;
    return read < v.length ? t('baro.matrix.ph.bandReading', { a: read, b: v.length }) : t('baro.matrix.ph.band', { k: v.filter((st) => st === 'hit').length, n: v.filter((st) => st === 'hit' || st === 'none').length }); };
  const openAll = b.total <= BAND_OPEN_ALL;
  // (the open bands start again only when the bands change — not when the current one moves inside them: the resolve's key
  //  holds the current one, and a press in a band of a large pick folded every band again — 걸음 7's measure caught it)
  const bandsKey = b.bands.map((x) => x.model.id).join(',');
  // (rc5 #1 · remount_check R3: the bands opened by hand are kept in the view for these bands — a hidden tab's body is taken down)
  const keptOpen = props.view.get('rollmatrix.open') as { bands?: string; open?: string[] } | undefined;
  const [open, setOpen] = useState<Set<string>>(() => new Set(keptOpen?.bands === bandsKey && keptOpen.open ? keptOpen.open : openAll ? b.bands.map((x) => x.model.id) : []));
  const firstBands = useRef(true);
  useEffect(() => { if (firstBands.current) { firstBands.current = false; return; } setOpen(new Set(openAll ? b.bands.map((x) => x.model.id) : [])); }, [bandsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const [ms, setMs] = useState<Record<string, RollMatrix | null>>({});
  const onM = useMemo(() => (id: string, m: RollMatrix | null) => setMs((p) => (p[id] === m ? p : { ...p, [id]: m })), []);
  const apis = useRef(new Map<string, BandApi>()).current;
  const root = useRef<HTMLDivElement | null>(null);
  const [bw, setBw] = useState(1000);
  useEffect(() => { const el = root.current; if (!el) return undefined; const ro = new ResizeObserver(() => setBw(Math.floor(el.getBoundingClientRect().width))); ro.observe(el); return () => ro.disconnect(); }, []);
  const [use, setUse] = useState<string | null>(null);
  const opened = b.bands.filter((x) => open.has(x.model.id));
  const using = use && open.has(use) ? use : opened[0]?.model.id ?? null; // (the band in use: its column profile and minimap)
  const loaded = opened.filter((x) => ms[x.model.id]);
  // the bands' one column extent: in bar order the length 95 % of the rolls reach (note 4.2 — one long roll does not set the
  // width · the longer ones scroll on); otherwise the longest
  const axisMax = useMemo(() => {
    if (!loaded.length) return undefined;
    if ((opt.col ?? 'bar') !== 'bar') return loaded.reduce((r, x) => Math.max(r, ms[x.model.id]!.axis.max || 1), 1);
    const lens: number[] = [];
    for (const x of loaded) {
      const mm = ms[x.model.id]!, far = new Map<number, number>();
      mm.cells.row.forEach((r, i) => { if (mm.cells.x1[i] > (far.get(r) ?? 0)) far.set(r, mm.cells.x1[i]); });
      far.forEach((v) => lens.push(v));
    }
    lens.sort((a2, b2) => a2 - b2);
    return lens.length ? Math.max(1, lens[Math.min(lens.length - 1, Math.ceil(0.95 * lens.length) - 1)]) : undefined;
  }, [loaded.map((x) => x.model.id).join(','), ms, opt.col]); // eslint-disable-line react-hooks/exhaustive-deps
  // one colour scale: the loaded bands' ranges joined — kept once every open band is read (review S5-6 Q5: it does not change
  // with scrolling, only with the pick · the index · the range mode · what is open)
  const frozen = useRef<{ key: string; s: Scale | null } | null>(null);
  const settingsB = useOldSettings();
  const skey = `${resolved.key}|${String(opt.metric)}|${String(opt.range)}|${opened.map((x) => x.model.id).join(',')}`;
  const all = loaded.length === opened.length;
  let scale: Scale | null = null;
  if (frozen.current?.key === skey) scale = frozen.current.s;
  else if (loaded.length && settingsB.k === 'ready') { // (the scale reads the analysis settings — 12/8 matrix_window)
    const m0 = ms[loaded[0].model.id]!;
    const ranges = { auto: span(loaded.map((x) => ms[x.model.id]!.ranges.auto)), all: span(loaded.map((x) => ms[x.model.id]!.ranges.all)) };
    scale = scaleFor({ ...m0, ranges }, ((opt.range as RangeMode) ?? 'auto'));
    if (all) frozen.current = { key: skey, s: scale };
  }
  // the window's commands for the drawing — every band's · the period on the head (one for the window)
  const period = periodOf(fence);
  const handlers = useRef<Record<string, () => boolean | void>>({});
  handlers.current = { 'matrix.full': () => { apis.forEach((a) => a.fit()); }, 'matrix.regionClear': () => { apis.forEach((a) => a.clearRegion()); },
    ...(period ? { 'matrix.periodClear': () => { setFence(withPeriod(fence, null)); }, 'period.clear': () => { setFence(withPeriod(fence, null)); } } : {}) };
  useWindowHandlers(win, handlers);
  const pLine = periodLine(period);
  useEffect(() => { report?.({ line: pLine, lineClear: pLine ? PERIOD_CLEAR : null }); }, [pLine]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (id: string) => { const n = new Set(open); if (n.has(id)) n.delete(id); else n.add(id); setOpen(n); props.view.set('rollmatrix.open', { bands: bandsKey, open: [...n] }); };
  // 걸음 5 (S5-6b ①): one period bar for the bands — their histograms joined (the loaded ones; the range note says how many)
  const th = theme();
  const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: 'new' }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const wordsHost = useMemo<WinHost>(() => ({ w: (k, sl) => t(k, sl), layers: true }), []);
  const joined = useMemo(() => {
    const ls = loaded.map((x) => ms[x.model.id]!);
    const j = joinedHist(ls.map((x) => x.hist));
    if (!j) return null;
    const sum = (f: (x: RollMatrix) => number) => ls.reduce((r, x) => r + (f(x) || 0), 0);
    return { ...ls[0], hist: j.hist, n_rolls: sum((x) => x.n_rolls), n_rolls_total: sum((x) => x.n_rolls_total), n_bars: sum((x) => x.n_bars) } as RollMatrix;
  }, [loaded.map((x) => x.model.id).join(','), ms]); // eslint-disable-line react-hooks/exhaustive-deps
  // 걸음 4: the arrow keys are the band's that holds the current bar (else the band in use) · past its rows: the next open band
  const curId = resolved.cur.ref?.kind === 'bar' ? resolved.cur.ref.id : null;
  const keysBand = b.bands.find((x) => curId?.startsWith(`${x.model.id}|`))?.model.id ?? using;
  const onEdge = (id: string, dir: 1 | -1, x: number) => {
    const i = opened.findIndex((y) => y.model.id === id);
    const next = opened[i + dir];
    if (next) apis.get(next.model.id)?.enter(dir, x);
  };
  // the band head's quick menu (place 'band' — NOTE_1125 8.5): its rolls are "these" (the frame's 이것들을 고름) · fold / open
  const menuBand = useRef<string | null>(null);
  handlers.current['matrix.bandFold'] = () => { if (menuBand.current) toggle(menuBand.current); };
  return (
    <div ref={root} className="baro-matrix-body baro-old" data-testid="matrix-body" data-bands={b.bands.length} data-open={opened.length} data-left={b.left.rolls}
      style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {joined && (
        <PaintProvider value={paint}><WinHostContext.Provider value={wordsHost}>
          <PeriodFilter m={joined} from={period?.from ?? null} to={period?.to ?? null} clickClears={false}
            onChange={(f, tt) => setFence(withPeriod(fence, f || tt ? { from: f, to: tt } : null))} />
        </WinHostContext.Provider></PaintProvider>
      )}
      {/* (review S5-6b ④ ③: the two grade numbers on one sheet — named once) */}
      <div className="small muted" data-testid="mx-band-legend" style={{ padding: '2px 0 6px' }}>{t('baro.mx.band.legend')}</div>
      {opened.length > 0 && !all && <div className="small muted" data-testid="mx-range-note">{t('baro.mx.band.range', { a: loaded.length, b: opened.length })}</div>}
      {b.bands.map((x) => (
        <BandRow key={x.model.id} band={x} isOpen={open.has(x.model.id)} toggle={() => toggle(x.model.id)} props={props} tv={tv} phLine={bandLine(x)}
          ctx={{ model: x.model, marks: x.marks, axisMax, scale: scale ?? undefined, compact: x.model.id !== using,
            maxH: Math.min(BAND_MAX_H, x.rolls * (b.total > BAND_SHORT ? BAND_ROW_SHORT : BAND_ROW) + BAND_AXIS), rowPx: b.total > BAND_SHORT ? BAND_ROW_SHORT : undefined, onM, apis, onUse: setUse, keys: x.model.id === keysBand, onEdge, narrow: bw < NARROW_PX }}
          onHead={(e) => props.pick(x.model, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey })}
          onHeadMenu={(e, rolls) => { e.preventDefault(); menuBand.current = x.model.id; props.menu({ place: 'band', ref: x.model, refs: rolls, head: `${x.eq} · ${x.product}` }, e.clientX, e.clientY); }} />
      ))}
      {b.left.bands > 0 && <div className="small muted" data-testid="mx-left" style={{ padding: '6px 0' }}>{t('baro.mx.band.left', { b: b.left.bands, n: b.left.rolls })}</div>}
    </div>
  );
}

type BandRowProps = { band: Band; isOpen: boolean; toggle: () => void; ctx: BandCtx; props: BodyProps; tv: number; phLine?: string | null;
  onHead: (e: React.MouseEvent) => void; onHeadMenu: (e: React.MouseEvent, rolls: TargetRef[]) => void };
// (review S5-7 ②: a press moves the current one — the resolve's key — and drew every band again: 324 bands, p95 38 ms. A folded
//  band draws again only when it opens · its rolls (its shares with them) · the window's width change; an open one always
//  — it draws the current cell. Its handlers read the latest through the same objects, so a kept row stays right.)
// (not the tree's version: every press tells the tree where the bar is (place) — a folded band's shares come with its rolls'
//  count, read once with the explorer's tree)
const BandRow = memo(BandRowInner, (a, z) => !a.isOpen && !z.isOpen && a.band.model.id === z.band.model.id && a.band.rolls === z.band.rolls && a.ctx.narrow === z.ctx.narrow && a.phLine === z.phLine);
function BandRowInner({ band, isOpen, toggle, ctx, props, onHead, onHeadMenu, phLine }: BandRowProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [seen, setSeen] = useState(false); // (asked when it comes into view — the bands below wait)
  useEffect(() => {
    const el = ref.current;
    if (!isOpen || seen || !el) return undefined;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); } }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [isOpen, seen]);
  const tree = baroTree();
  const rolls = tree?.children(band.model, {}) ?? [];
  const shares = rolls.map((r) => tree?.describe(r).gshare ?? null);
  const graded = shares.filter((x): x is number[] => !!x && x.length === 5);
  const mean = graded.length ? [0, 1, 2, 3, 4].map((k) => graded.reduce((s, x) => s + x[k], 0) / graded.length) : null;
  const le = mean ? mean[2] + mean[3] + mean[4] : null;
  // (the folded strip's cells: the frame's tooltip — the roll and its layer-grade shares; review S5-6b ④: "층 등급", not the
  //  bars' final grades of the open band's right column)
  const tipAt = (i: number, x: number, y: number) => {
    const s = shares[i], r = rolls[i];
    if (!r) { props.tip(null, 0, 0); return; }
    props.tip([`${tree?.describe(r).label ?? ''} · ${t('baro.mx.band.layerGrades')}`, s ? GRADES.map((g, k) => `${g} ${Math.round((s[k] ?? 0) * 100)} %`).filter((_, k) => (s[k] ?? 0) > 0).join(' · ') : t('baro.mx.band.noGrades')], x, y);
  };
  return (
    <section ref={ref} className="mx-band" data-testid="mx-band" data-model={band.model.id} data-open={isOpen ? '1' : '0'}>
      <div className="mx-band-head" data-testid="mx-band-head" onClick={onHead} onContextMenu={(e) => onHeadMenu(e, rolls)}>
        <button type="button" className="mx-band-fold" aria-expanded={isOpen} aria-label={t(isOpen ? 'baro.mx.band.fold' : 'baro.mx.band.open')} onClick={(e) => { e.stopPropagation(); toggle(); }}>{isOpen ? '▾' : '▸'}</button>
        <b>{band.eq} · {band.product}</b>
        <span>{t('baro.mx.band.rolls', { n: band.rolls })}</span>
        {mean && <FoldedStrip shares={[mean]} wide testid="mx-band-share" />}
        {le != null && <span>{t('baro.mx.band.le', { p: Math.round(le * 100) })}</span>}
        {phLine && <span data-testid="mx-band-ph">● {phLine}</span>}
        {/* (review S5-7 ①: a folded band is one line — its rolls' cells on the head's line, cut with "+n") */}
        {!isOpen && <FoldedStrip shares={shares} onTip={tipAt} onLeave={() => props.tip(null, 0, 0)} fit />}
      </div>
      {isOpen && (seen ? <OneMatrix {...props} band={ctx} /> : <div style={{ height: ctx.maxH }} />)}
    </section>
  );
}

/** A folded band: a cell per roll — its layer-grade shares A … E stacked (the explorer's numbers; none: an empty cell). */
function FoldedStrip({ shares, wide = false, testid = 'mx-band-folded', onTip, onLeave, fit = false }: { shares: (number[] | null)[]; wide?: boolean; testid?: string;
  onTip?: (i: number, x: number, y: number) => void; onLeave?: () => void; fit?: boolean }) {
  const c = useRef<HTMLCanvasElement | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const [room, setRoom] = useState(0); // (fit: the cells the line's rest holds)
  useEffect(() => { const el = box.current; if (!fit || !el) return undefined; const ro = new ResizeObserver(() => setRoom(Math.floor(el.getBoundingClientRect().width))); ro.observe(el); return () => ro.disconnect(); }, [fit]);
  const W = wide ? 62 : 10, H = wide ? 10 : 14, G = 2; // (wide: the band head's one bar — the shares left to right)
  const PLUS = 36; // (room for "+n")
  const n = fit ? Math.max(0, Math.min(shares.length, Math.floor((room - (shares.length * (W + G) > room ? PLUS : 0)) / (W + G)))) : shares.length;
  const shown = fit ? shares.slice(0, n) : shares;
  const cvEpoch = useCanvasEpoch(); // (검토 S7-163d B: drawn again after the GPU lost the canvas · the page shown again)
  useEffect(() => {
    const el = c.current;
    if (!el) return;
    const dpr = window.devicePixelRatio || 1, w = Math.max(1, shown.length * (W + G));
    el.width = w * dpr; el.height = H * dpr; el.style.width = `${w}px`; el.style.height = `${H}px`;
    const ctx = el.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr); ctx.clearRect(0, 0, w, H);
    shown.forEach((s, i) => {
      const x = i * (W + G);
      if (!s) { ctx.strokeStyle = color('chart-rule'); ctx.strokeRect(x + 0.5, 0.5, W - 1, H - 1); return; }
      let y = 0, xx = x;
      GRADES.forEach((g, k) => {
        ctx.fillStyle = GRADE_COLORS[g];
        if (wide) { const w = (s[k] ?? 0) * W; ctx.fillRect(xx, 0, w, H); xx += w; } else { const h = (s[k] ?? 0) * H; ctx.fillRect(x, y, W, h); y += h; }
      });
    });
  }, [cvEpoch, shown.map((s) => (s ? s.join(',') : '-')).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={box} className={wide ? 'mx-band-share' : 'mx-band-folded'} data-testid={testid} data-shown={shown.length} data-all={shares.length} aria-label={t(wide ? 'baro.mx.band.layerGrades' : 'baro.mx.band.folded')}>
      <canvas ref={c} onMouseMove={onTip ? (e) => { const r = e.currentTarget.getBoundingClientRect(); onTip(Math.floor((e.clientX - r.left) / (W + G)), e.clientX, e.clientY); } : undefined} onMouseLeave={onLeave} />
      {fit && shown.length < shares.length && <span className="mx-band-more" data-testid="mx-band-more">+{shares.length - shown.length}</span>}
    </div>
  );
}
