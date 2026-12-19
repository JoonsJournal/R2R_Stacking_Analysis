// 7단계 차례 1 걸음 4-2 (S7_차례1_걸음4_걸음0 §1 · §3 · S7-30 §3): the equipment × model grid — 현상 지도 B (a phenomenon's
// share · backend eqview/maps B) or 설비 비교 (rc8's quality numbers · backend eqview/quality), one body for both kinds.
// The question comes from the one place (eqview/question — mapQuestion · qualityQuestion); the colour is the window's
// option. Rows narrow the equipment (걸음 3's lines) · columns the models only (이 모델로 · 빼고). The MARGIN's middle is
// better when higher — its scale is turned so the bad side stays red (U-155). A row or column picked here is the grid's own
// (as map A's — the grid follows the set).
import { MATRIX_METRIC, setOptCarry } from './optCarry';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useWindowHandlers } from '../core/app/handlers';
import { CellSay } from '../core/frame';
import { useResult, type Question } from '../core/results';
import { compareOnce } from './eqrankBody';
import { useAsync } from '../hooks';
import { DetailRows } from '../core/frame';
import { t } from '../core/terms';
import { type CauseMark, useCauseMarks } from './eqview/causeMarks';
import type { BodyProps } from '../core/windows/kind';
import type { TargetRef } from '../core/targets/types';
import { EqGrid, type GridHit, type GridMenu } from './eqgrid/EqGrid';
import { seq, floor } from './eqgrid/ramp';
import { ink } from '../lib/theme';
import type { Cell, GridData, Line } from './eqgrid/types';
import { mapQuestion, qualityQuestion } from './eqview/question';
import { CellCard } from './eqview/CellCard';
import { PickedBars } from './pickedBars';
import { canCount, canKeep, colMark, colTip, rowMark, rowTip, type Split, splitLine, splitWeak } from './eqview/splitWords';
import { colourOf, gridView, type Colour } from './eqgridOptions';
import { periodOf } from './period';
import { periodLine, PERIOD_CLEAR } from './periodLine';
import { denomLine } from './eqmapBody'; // (U-180 §2-2: one function for the denominator)
import { carryCell, clearCarry } from './carry';
import { gridStrip, mapHi } from './eqResultPics';
import { color, theme } from '../core/style/theme';

type Answer = { map: GridData; l1?: { done: number; total: number }; cause?: Record<string, CauseMark> }; // (U-175: the cause ledger's verdicts — map B)
const pct = (v: number | undefined | null) => (v == null ? '–' : `${Math.round(v * 1000) / 10} %`);
const num = (v: number | undefined | null) => (v == null ? '–' : v.toFixed(2));

/** The colour's name (the head line · the legend). */
export const colourName = (c: Colour) => (c.k === 'ph' ? t(`baro.eqmap.ph.${c.ph}`) : t(`baro.opt.eqgrid.colour.q.${c.metric}`));

/** The tooltip's lines for a cell (a share with its interval · the MARGIN's middle; short says its count, never a value). */
/** The MARGIN middle's scale: rc8's rule (CompareGrid — the lowest ~ the highest cell, higher is better) with a floor on its span
 *  (검토 S7-34 §1-2: a 0.7 %p spread drawn lightest ~ darkest overstates it): narrower than MID_SPAN, it is widened about its
 *  centre — as the shares' scale has its top floor (geom.scaleTop 0.1). MID_SPAN is a display choice (asked of the reviewer). */
export const MID_SPAN = 1;
export function midScale(lo: number, hi: number): { lo: number; hi: number; flip: true } {
  if (hi - lo >= MID_SPAN) return { lo, hi, flip: true };
  const c = (lo + hi) / 2;
  return { lo: c - MID_SPAN / 2, hi: c + MID_SPAN / 2, flip: true };
}

export function gridTip(c: Colour, row: Line, col: Line, x: Cell | undefined): string[] {
  const head = `${row.id} · ${col.id}`;
  if (!x || x.state === 'none') return [head, t('baro.eqgrid.tip.none')];
  if (x.state === 'pending') return [head, t('baro.eqmap.tip.pending', { n: x.n })];
  const q = x as Cell & { rolls?: number };
  if (c.k === 'ph') {
    if (x.state === 'short') return [head, t('baro.eqmap.tip.short', { seen: x.seen ?? 0, n: x.n }), ...denomLine(x)];
    return [head, `${colourName(c)} — ${t('baro.eqmap.tip.share', { hit: x.hit ?? 0, seen: x.seen ?? 0, v: pct(x.v) })}`, ...denomLine(x), t('baro.eqmap.tip.ci', { lo: pct(x.lo), hi: pct(x.hi), n: x.n }),
      ...(x.trend ? [t('baro.eqmap.tip.trend')] : [])];
  }
  if (x.state === 'short') return [head, t('baro.eqgrid.tip.qshort', { n: x.n, r: q.rolls ?? 0 })];
  const val = c.metric === 'mid' ? `${colourName(c)} ${num(x.v)}` : `${colourName(c)} ${t('baro.eqgrid.tip.qshare', { hit: x.hit ?? 0, n: x.n, v: pct(x.v) })}`;
  return [head, val, ...(c.metric === 'mid' ? [] : [t('baro.eqmap.tip.ci', { lo: pct(x.lo), hi: pct(x.hi), n: x.n })]), t('baro.eqgrid.tip.qn', { n: x.n, r: q.rolls ?? 0 }),
    ...(x.trend ? [t('baro.eqgrid.tip.qtrend')] : [])];
}

export function makeGridBody(initial: string) {
  return function EqgridBody({ resolved, opt, win, fence, report, tip, menu, look, open, view: wv, pick, lead, pickMany }: BodyProps) {
    const root = resolved.units[0]?.ref.root ?? '';
    const colour = useMemo(() => colourOf(opt, initial), [opt]);
    const q = useMemo<Question | null>(() => (!root ? null : colour.k === 'ph' ? mapQuestion(root, resolved.key, fence, { kind: 'B', ph: colour.ph })
      : qualityQuestion(root, resolved.key, fence, colour.metric)), [root, resolved.key, fence, colour]);
    const r = useResult(win, q, 'grid');
    const ans = (r.cell?.data ?? null) as Answer | null;
    const marks = useCauseMarks(colour.k === 'ph' ? ans?.cause : null, root, pick, open, colour.k === 'ph' ? colour.ph : undefined, lead, pickMany); // (U-175 · map B: the phenomenon shown · U-181: carried)
    // (걸음 5: map B's split — the same question's other piece; the quality colour has none)
    const rs = useResult(`${win}:split`, colour.k === 'ph' ? q : null, 'split');
    const split = colour.k === 'ph' ? ((rs.cell?.data as { split?: Split } | null)?.split ?? null) : null;
    const canOnly = opt.canOnly === true && !!split;
    const data = useMemo<GridData | null>(() => {
      const m = ans?.map ?? null;
      if (!m || !canOnly || !split) return m;
      const k = canKeep(split);
      return { ...m, rows: m.rows.filter((x) => k.rows.has(x.id)), cols: m.cols.filter((x) => k.cols.has(x.id)) };
    }, [ans, canOnly, split]);
    const band = useMemo(() => (split ? { title: t('baro.split.band'), label: (l: Line) => rowMark(split.rows[l.id]), tip: (l: Line) => rowTip(l.id, split.rows[l.id]) } : undefined), [split]);
    const colBand = useMemo(() => (split ? { label: (l: Line) => colMark(split.cols[l.id]), tip: (l: Line) => colTip(l.id, split.cols[l.id]) } : undefined), [split]);
    // (rc5 #6: 제품 모델끼리 묶기 · 설비 효과 순 — the rows' place in rc8's effects: 설비 순위's answer (compareOnce — asked once))
    const byRank = opt.order === 'bymodel' || opt.order === 'byeffect';
    const [cmp] = useAsync(() => (byRank && root ? compareOnce(root, 'C') : Promise.resolve(null)), [byRank, root]);
    const rank = useMemo(() => (cmp && cmp.available ? new Map(cmp.effects.map((e, i) => [e.equip, i])) : undefined), [cmp]);
    const view = useMemo(() => ({ ...gridView(opt), ...(rank ? { rank } : {}) }), [opt, rank]);
    // the scale: shares from 0 (the default) · the MARGIN's middle lo ~ hi, turned (higher is better)
    const scale = useMemo(() => {
      if (!data || colour.k !== 'q' || colour.metric !== 'mid') return undefined;
      const vs = Object.values(data.cells).map((x) => x.v).filter((v): v is number => v != null);
      return vs.length ? midScale(vs.reduce((a, b) => Math.min(a, b)), vs.reduce((a, b) => Math.max(a, b))) : undefined;
    }, [data, colour]);
    // the head: the colour · '데이터 세트 전부' · '계산 a / b' (phenomena) · the period with its ×
    const p = periodLine(periodOf(fence));
    const whole = resolved.units.length > 0 && resolved.units.every((u) => u.from.some((f) => f.kind === 'dataset')) ? t('baro.eqmap.line.whole', { n: resolved.units.length }) : null;
    // (검토 S7-34 §1-3: what is seen with the target — fewer rows drawn than equipment targeted when rows with no value are hidden)
    // (검토 S7-57e §2-1: rc8's [맞춤] — the tool row's · its size words '칸 w×h px' in the head line)
    const [fit, setFit] = useState(0), [cell, setCell] = useState<[number, number] | null>(null);
    const handlers = useRef<Record<string, () => boolean | void>>({}); const fitNow = () => { setFit((n) => n + 1); }; handlers.current = { 'eqmapb.fit': fitNow, 'eqcompare.fit': fitNow };
    useWindowHandlers(win, handlers);
    const cellWords = cell ? t('baro.eqgrid.line.cell', { w: cell[0], h: cell[1] }) : null;
    const nShown = data?.rows.length ?? null, nAll = resolved.units.length;
    const shown = nShown != null && nShown < nAll ? t('baro.eqgrid.line.shown', { a: nShown, b: nAll }) : null;
    const l1 = colour.k === 'ph' && ans?.l1 && ans.l1.done < ans.l1.total ? t('baro.eqmap.line.l1', { a: ans.l1.done.toLocaleString(), b: ans.l1.total.toLocaleString() }) : null;
    const name = colourName(colour);
    const models = fence.only?.model?.length ? t('baro.eqgrid.line.models', { n: fence.only.model.length }) : null; // (S7-31 ②: the targets are equipment — the model filter said here)
    const cc = split ? canCount(split) : null; // (U-125: what the split can tell apart — or why nothing)
    const can = splitLine(split, cc); // (검토 S7-40a §2: near nothing told apart — why, and that a longer period helps)
    useEffect(() => { report?.({ line: [name, shown ?? whole, models, cellWords, can, l1, p].filter(Boolean).join(' · ') || null, lineClear: p ? PERIOD_CLEAR : null }); }, [name, whole, shown, models, cellWords, can, l1, p]); // eslint-disable-line react-hooks/exhaustive-deps
    // (rc5 #3: the rows · columns · cell pressed are the window's view — the detail pane's '선택 항목' reads them; keyed by the
    //  grid's colour — the group's view is shared, and 현상 지도 B · 설비 × 모델 비교 are two grids of one group)
    const selR = (wv.get(`grid.${initial}.selR`) as string[] | undefined) ?? [], selC = (wv.get(`grid.${initial}.selC`) as string[] | undefined) ?? [];
    const setSelR = (f: (s: string[]) => string[]) => wv.set(`grid.${initial}.selR`, f(selR)), setSelC = (f: (s: string[]) => string[]) => wv.set(`grid.${initial}.selC`, f(selC));
    const eqRef = (id: string): TargetRef => ({ root, kind: 'eq', id });
    const epRef = (eq: string, m: string): TargetRef => ({ root, kind: 'product', id: `${eq}|${m}` }); // (잇기 대조표 E5 · E6 · E8: a cell = that equipment's model)
      const modelRef = (m: string): TargetRef => ({ root, kind: 'model', id: `*|${m}` }); // (a column: the model across equipment — its own kind, no tree node: the lines for a tree's model row do not take it)
    const toggle = (s: string[], id: string, add: boolean) => (add ? (s.includes(id) ? s.filter((x) => x !== id) : s.concat(id)) : [id]);
    const cellAt = (wv.get(`grid.${initial}.cell`) as { row: string; col: string } | null | undefined) ?? null; // (걸음 6: the card's cell — a phenomenon's colour)
    const setCellAt = (c: { row: string; col: string } | null) => wv.set(`grid.${initial}.cell`, c);
    const onPick = (h: GridHit, m: { ctrl: boolean; shift: boolean }) => {
      if (h.kind === 'col') { setSelC((s) => toggle(s, h.col, m.ctrl)); return; }
      if (h.kind === 'cell' && !m.ctrl) { setCellAt({ row: h.row, col: h.col }); if (colour.k === 'ph') carryCell(root, h.row, h.col, colour.ph); } // (U-181: map B's cell — equipment × model × the phenomenon shown)
      if (h.kind === 'row' && !m.ctrl) clearCarry();
      setSelR((s) => toggle(s, h.row, m.ctrl));
      if (h.kind === 'cell' && !m.ctrl) lead?.(epRef(h.row, h.col)); // (잇기 대조표 E5 · E8: the following windows read that equipment × model)
    };
    const onMenu = (at: GridMenu, x: number, y: number) => {
      if (at.place === 'col') { const cs = at.cols.map(modelRef); menu({ place: 'mcol', ref: null, refs: cs, head: at.cols.join(' · ') }, x, y); return; } // (a model column — its own place, no tree target: only its lines)
      const rows = at.place === 'cell' && selR.includes(at.rows[0]) ? selR : at.rows;
      const refs = rows.map(eqRef);
      if (at.place === 'cell' && at.cols[0] && colour.k === 'ph') carryCell(root, at.rows[0], at.cols[0], colour.ph); else if (at.place === 'row') clearCarry();
      if (at.place === 'cell' && colour.k !== 'ph') { const m = MATRIX_METRIC[colour.metric]; if (m) setOptCarry({ kinds: ['rollmatrix'], opts: { metric: m }, from: t(initial === 'settle' ? 'baro.kind.eqmapb' : 'baro.kind.eqcompare'), what: colourName(colour) }); } // (E8: a quality colour → the roll matrix's metric)
      if (at.place === 'cell' && colour.k === 'ph') setOptCarry({ kinds: ['rollmatrix'], opts: { overlay: 'ph', markPh: colour.ph }, from: t(initial === 'settle' ? 'baro.kind.eqmapb' : 'baro.kind.eqcompare'), what: colourName(colour) }); // (E7: the phenomenon shown → the matrix's marks)
      menu({ place: at.place, ref: refs[0] ?? null, refs }, x, y);
    };
    return (
      <div className="baro-eqgrid-body" data-testid="eqgrid-body" data-ds={root} data-colour={colour.k === 'ph' ? colour.ph : `q.${colour.metric}`}
        data-split={cc ? `${cc.eq[0]}/${cc.eq[1]}|${cc.model[0]}/${cc.model[1]}|${split!.groups}` : ''}
        style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', padding: 8, gap: 6 }}>
        {data && <GridLegend colour={colour} scale={scale} data={data} split={!!split} />}
        {split && open && splitWeak(split, cc) && ( /* (검토 S7-40a §2 ②: the split cannot stand on this period — the same-model comparison instead) */
          <div className="small" data-testid="split-to-rank" style={{ padding: '2px 0' }}>
            <button type="button" className="core-link small" data-cmd="open.eqrank" onClick={() => open('eqrank')}>{t('baro.split.toRank')}</button></div>)}
        <div style={{ flex: 1, minHeight: 0 }}>
          {data && <EqGrid data={data} view={view} label={name} fitNonce={fit} onCell={(w, h) => setCell((c) => (c && c[0] === w && c[1] === h ? c : [w, h]))} picked={{ rows: selR, cols: selC, cells: cellAt ? [`${cellAt.row}|${cellAt.col}`] : [] }} onPick={onPick} onMenu={onMenu} tip={tip} scale={scale} band={band} colBand={colBand} verdict={marks.verdict} rings={marks.rings}
            tipLines={(row, col, cell) => gridTip(colour, row, col, cell)} onDouble={(h) => { if (h.kind === 'cell') look(epRef(h.row, h.col)); else if (h.kind !== 'col') look(eqRef(h.row)); }} />}
        </div>
        {cellAt && data && colour.k === 'ph' && <CellCard root={root} target={resolved.key} fence={fence} win={win} eq={cellAt.row} ph={colour.ph} model={cellAt.col}
          cell={data.cells[`${cellAt.row}|${cellAt.col}`]} look={look} />}
        <CellSay cell={r.cell} start={r.start} leave={r.leave} />
      </div>
    );
  };
}

/** The legend (U-155 · S7-30 §2 ③): the colour and its scale bright, the rest in [?]. */
function GridLegend({ colour, scale, data, split = false }: { colour: Colour; scale?: { lo: number; hi: number; flip?: boolean }; data: GridData; split?: boolean }) {
  const vs = Object.values(data.cells).map((x) => x.v).filter((v): v is number => v != null);
  const hi = scale ? scale.hi : vs.reduce((a, b) => Math.max(a, b), 0.1); // (shares: 0 ~ the largest, 10 % at least — as the grid's own scale)
  const lo = scale ? scale.lo : 0;
  const stops = [0, 0.25, 0.5, 0.75, 1].map((f) => `${seq(floor() + (1 - floor()) * f, 0, 1)} ${f * 100}%`).join(', ');
  const mid = colour.k === 'q' && colour.metric === 'mid';
  const ends = mid ? [num(hi), num(lo)] : [pct(lo), pct(hi)]; // (the MARGIN: left = high (good), right = low (bad — red))
  const words = colour.k === 'ph' ? t('baro.eqgrid.legend.ph', { what: colourName(colour) }) : mid ? t('baro.eqgrid.legend.mid') : t('baro.eqgrid.legend.share', { what: colourName(colour) });
  const help = colour.k === 'ph' ? [t('baro.eqgrid.legend.cellPh'), t('baro.eqmap.legend.states'), t('baro.eqmap.legend.period'), t('baro.eqmap.legend.help'), t('baro.eqmap.legend.cause')]
    : [t('baro.eqgrid.legend.cellQ'), t('baro.eqgrid.legend.statesQ'), t('baro.eqgrid.legend.periodQ'), t('baro.eqmap.legend.cause')];
  return (
    <div className="small baro-eqmap-legend" data-testid="eqgrid-legend" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 12px' }}>
      <span>{words}</span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        {ends[0]}<span aria-hidden style={{ display: 'inline-block', width: 96, height: 10, background: `linear-gradient(to right, ${stops})` }} />{ends[1]}
      </span>
      <span className="muted" data-testid="eqgrid-legend-help" style={{ cursor: 'help' }} title={help.join('\n')}>[?]</span>
      {split && ( /* (검토 S7-34 §1-4: the split strips' chips by tone — the words; a row's own word and why on its tooltip) */
        <span data-testid="eqgrid-legend-split" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>{t('baro.split.band')}:
          {([['strong', seq(1, 0, 1), 'baro.split.legend.strong'], ['mid', ink('#1C1F24'), 'baro.split.legend.mid'], ['muted', ink('#8A929C'), 'baro.split.legend.muted']] as const).map(([k, c, w]) => (
            <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><i aria-hidden style={{ display: 'inline-block', width: 16, height: 10, background: c }} />{t(w)}</span>))}
        </span>)}
    </div>
  );
}

/** rc5 #3 (S7_설비원인 §1 — 현상 지도 B · 설비 × 모델 비교의 세 탭): the body's question (the frame tags the part's key — S7-75 §2). */
function useGrid(p: BodyProps, initial: string): { d: GridData | null; colour: Colour } {
  const root = p.resolved.units[0]?.ref.root ?? '';
  const colour = useMemo(() => colourOf(p.opt, initial), [p.opt]); // eslint-disable-line react-hooks/exhaustive-deps
  const q = useMemo<Question | null>(() => (!root ? null : colour.k === 'ph' ? mapQuestion(root, p.resolved.key, p.fence, { kind: 'B', ph: colour.ph })
    : qualityQuestion(root, p.resolved.key, p.fence, colour.metric)), [root, p.resolved.key, p.fence, colour]);
  return { d: ((useResult(p.win, q, 'grid').cell?.data ?? null) as Answer | null)?.map ?? null, colour };
}
const valOf = (c: Colour, v: number | null | undefined) => (c.k === 'q' && c.metric === 'mid' ? num(v) : pct(v));
const told = (x: Cell | undefined) => !!x && x.state !== 'none' && x.state !== 'pending' && x.state !== 'short' && x.v != null;
export function makeGridParts(initial: string) {
  /** '선택 항목': the cell pressed (the tooltip's lines) · each row and column pressed with its highest cells. */
  function Picked(p: BodyProps) {
    const { d, colour } = useGrid(p, initial);
    if (!d) return null;
    const selR = ((p.view.get(`grid.${initial}.selR`) as string[] | undefined) ?? []).filter((r) => d.rows.some((x) => x.id === r));
    const selC = ((p.view.get(`grid.${initial}.selC`) as string[] | undefined) ?? []).filter((c) => d.cols.some((x) => x.id === c));
    const at = (p.view.get(`grid.${initial}.cell`) as { row: string; col: string } | null | undefined) ?? null;
    if (!selR.length && !selC.length) return <div className="t-body muted" style={{ padding: '0 12px' }} data-testid="eqgrid-picked" data-n={0}>{t('baro.eqgrid.pickHint')}</div>;
    const out: [string, string][] = [];
    const cell = at && selR.includes(at.row) ? d.cells[`${at.row}|${at.col}`] : undefined;
    if (at && cell) { const [head, ...more] = gridTip(colour, d.rows.find((x) => x.id === at.row)!, d.cols.find((x) => x.id === at.col) ?? { id: at.col }, cell); out.push([t('baro.eqmap.p.cell'), head], ...more.map((m) => ['', m] as [string, string])); }
    const line = (ids: { id: string; x: Cell | undefined }[]) => { const h = ids.filter((y) => told(y.x)).sort((a, b) => (b.x!.v ?? 0) - (a.x!.v ?? 0)).slice(0, 4);
      return h.length ? h.map((y) => `${y.id} ${valOf(colour, y.x!.v)}`).join(' · ') : t('baro.eqgrid.p.none'); };
    if (colour.k === 'ph') { // (rc10 N5 · U-187: shares — each line's words led by a bar on the map's scale (the legend's end) · a quality colour keeps its words — its scale is not from 0)
      const items = (ids: { id: string; x: Cell | undefined }[]) => ids.filter((y) => told(y.x)).sort((a, b) => (b.x!.v ?? 0) - (a.x!.v ?? 0)).slice(0, 4).map((y) => ({ k: y.id, word: y.id, v: y.x!.v ?? 0 }));
      const lines = [...selR.slice(0, 10).map((r) => ({ id: r, items: items(d.cols.map((c) => ({ id: c.id, x: d.cells[`${r}|${c.id}`] }))) })),
        ...selC.slice(0, 6).map((c) => ({ id: c, items: items(d.rows.map((r) => ({ id: r.id, x: d.cells[`${r.id}|${c}`] }))) }))];
      return <div data-testid="eqgrid-picked" data-n={selR.length + selC.length} data-cell={at && cell ? `${at.row}|${at.col}` : ''}>{out.length > 0 && <DetailRows rows={out} />}
        <PickedBars lines={lines} hi={mapHi(d.cells)} testid="eqgrid-pbars" none={t('baro.eqgrid.p.none')} /></div>;
    }
    for (const r of selR.slice(0, 10)) out.push([r, line(d.cols.map((c) => ({ id: c.id, x: d.cells[`${r}|${c.id}`] })))]);
    for (const c of selC.slice(0, 6)) out.push([c, line(d.rows.map((r) => ({ id: r.id, x: d.cells[`${r.id}|${c}`] })))]);
    return <div data-testid="eqgrid-picked" data-n={selR.length + selC.length} data-cell={at && cell ? `${at.row}|${at.col}` : ''}><DetailRows rows={out} /></div>;
  }
  /** '결과' (rc10 #20 · 차례 29 · U-187): the colour · rows × columns · the cells by state (one line) · the cells with a value on one
   *  dot strip — its ends = the lowest ~ the highest cell (▼ · ▲ marks · the values at the ends · the cells' names under them ·
   *  everything in balloons) · '읽는 법' one line. The '가장 높은 · 낮은 칸' lines are gone — the marks say them. */
  function Result(p: BodyProps) {
    const { d, colour } = useGrid(p, initial);
    if (!d) return null;
    const th = theme();
    const st: Record<string, number> = {};
    const vs: { k: string; v: number }[] = [];
    for (const k of Object.keys(d.cells)) { const x = d.cells[k]; st[x.state] = (st[x.state] ?? 0) + 1; if (told(x)) vs.push({ k, v: x.v! }); }
    const rows: [string, string][] = [
      [t('baro.eqgrid.r.colour'), colourName(colour)],
      [t('baro.relation.r.data'), t('baro.eqgrid.r.size', { r: d.rows.length, c: d.cols.length })],
      [t('baro.eqmap.r.cells'), ['some', 'zero', 'short', 'pending', 'none'].filter((k) => st[k]).map((k) => `${colour.k === 'q' && k === 'some' ? t('baro.eqgrid.r.val') : t(`baro.eqmap.r.st.${k}`)} ${st[k]}`).join(' · ')],
    ];
    const SW = 232, X0 = 8, g = gridStrip(vs, X0, SW - 2 * X0), cy = 12, key = (k: string) => k.replace('|', ' · ');
    const ink1 = color('text-1', th), ink3 = color('text-3', th), acc = color('accent', th);
    return (
      <div data-testid="eqgrid-result" data-rows={d.rows.length} data-cols={d.cols.length} data-told={vs.length}>
        <DetailRows rows={rows} />
        {g.hi && g.lo && (
          <div style={{ margin: '4px 12px' }}>
            <svg width={SW} height={40} data-testid="eqgrid-r-strip" data-n={vs.length} data-lo={g.lo.v} data-hi={g.hi.v} data-x0={X0} data-w={SW - 2 * X0} style={{ display: 'block' }}>
              <line x1={X0} x2={SW - X0} y1={cy} y2={cy} stroke={color('chart-rule', th)} strokeWidth={1} />
              {vs.map((c) => <circle key={c.k} data-testid="eqgrid-r-dot" data-k={c.k} data-v={c.v} cx={g.x(c.v)} cy={cy} r={3} fill={ink3} fillOpacity={0.55}><title>{`${key(c.k)} ${valOf(colour, c.v)}`}</title></circle>)}
              <path data-testid="eqgrid-r-lo" data-k={g.lo.k} data-v={g.lo.v} d={`M${g.x(g.lo.v) - 5} ${cy - 10} h10 l-5 7 z`} fill={acc}><title>{`${t('baro.eqgrid.r.lo')} ${key(g.lo.k)} ${valOf(colour, g.lo.v)}`}</title></path>
              <path data-testid="eqgrid-r-hi" data-k={g.hi.k} data-v={g.hi.v} d={`M${g.x(g.hi.v) - 5} ${cy - 3} h10 l-5 -7 z`} fill={acc}><title>{`${t('baro.eqgrid.r.hi')} ${key(g.hi.k)} ${valOf(colour, g.hi.v)}`}</title></path>
              <text x={X0} y={cy + 22} fontSize={12} fill={ink1} textAnchor="start">{valOf(colour, g.lo.v)}</text>
              {g.hi !== g.lo && <text x={SW - X0} y={cy + 22} fontSize={12} fill={ink1} textAnchor="end">{valOf(colour, g.hi.v)}</text>}
            </svg>
            <div className="t-label" style={{ display: 'flex', justifyContent: 'space-between', gap: 8, width: SW, fontSize: 12 }}>
              <span title={`${t('baro.eqgrid.r.lo')} ${key(g.lo.k)}`} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>▼ {key(g.lo.k)}</span>
              {g.hi !== g.lo && <span title={`${t('baro.eqgrid.r.hi')} ${key(g.hi.k)}`} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0, textAlign: 'right' }}>▲ {key(g.hi.k)}</span>}
            </div>
            <div className="t-label muted" data-testid="eqgrid-r-read" style={{ width: SW, fontSize: 12 }}>{t('baro.eqgrid.r.read')}</div>
          </div>)}
      </div>);
  }
  return { picked: Picked, result: Result };
}
