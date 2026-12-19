// 7단계 차례 1 걸음 3-3 (S7_차례1_걸음0 §5 · §8 · S7_차례1_걸음3_걸음0 §2): 현상 지도 A — equipment × phenomenon, a cell the
// share of the rolls it came out in (of the rolls it could be seen in). The question is the one place's (eqview/question
// mapQuestion — the same target · fence give the same question, asked once); the answer is drawn by the grid part as it
// comes (backend eqview/maps — rows · cols · cells). Above the grid the legend (U-155): what the colour is, a cell, the
// scale strip, the states, '함께 나온다 ≠ 때문이다' and what the period counts (S7-23 §3 — the rolls overlapping it).
// The head's line: '계산 a / b' while the data set's L1 job runs (§1-5). A row picked in the map is the map's own (3-4 —
// its menu narrows the fence: 이 설비들로 · 빼고); Enter → map B is 걸음 4.
import { useEffect, useMemo } from 'react';
import { CellSay, DetailRows } from '../core/frame';
import { useResult, type Question } from '../core/results';
import { t } from '../core/terms';
import type { BodyProps } from '../core/windows/kind';
import type { TargetRef } from '../core/targets/types';
import { EqGrid, type GridHit, type GridMenu } from './eqgrid/EqGrid';
import { floor, seq, ZERO } from './eqgrid/ramp';
import { color } from '../core/style/theme';
import { bandSegs } from './headPics';
import { mapHi, phRows, ST_ORDER } from './eqResultPics';
import type { Cell, GridData, Line } from './eqgrid/types';
import { mapQuestion } from './eqview/question';
import { CellCard } from './eqview/CellCard';
import { PickedBars } from './pickedBars';
import { PH7, viewOf } from './eqmapOptions';
import { type CauseMark, useCauseMarks } from './eqview/causeMarks';
import { periodOf } from './period';
import { periodLine, PERIOD_CLEAR } from './periodLine';
import { carryCell, clearCarry } from './carry';
import { DispLine } from './DispLine';
import { CalcLine } from './CalcLine';

/** The phenomena (the columns — the server's order): their short head and their full name. */
export const PHENOMENA = ['settle', 'radius', 'sway', 'cam_noise', 'jig', 'cam_flip', 'cam_step', 'other'];
type Answer = { map: GridData; l1: { done: number; total: number; state: string; capped?: boolean }; cause?: Record<string, CauseMark> }; // (U-175: the cause ledger's verdicts)


const pct = (v: number | undefined) => (v == null ? '–' : `${Math.round(v * 1000) / 10} %`);

/** U-180 §2-2 (검토 S7-93a): the denominator said — the rolls the phenomenon could be seen on out of all (one function: map A ·
 *  map B · 설비 × 모델 비교). None when every roll could be seen. */
const CALC_SLOT = 45; // (the stale line's height 39 + its 6 px margin — the running line is the same or a little taller)

export function denomLine(c: Cell | undefined): string[] {
  if (!c || c.seen == null || c.seen >= c.n) return [];
  return [t('baro.eqmap.tip.denom', { seen: c.seen, n: c.n, un: c.n - c.seen })];
}
/** U-180 §2-2: a phenomenon column's head — when a roll can be read for it (the backend eqview/measure.seen · MIN_BARS). */
const COND_PH = new Set(['settle', 'radius', 'jig', 'sway', 'cam_noise']);
export const colTipOf = (col: Line): string[] => [t(`baro.eqmap.ph.${col.id}`), ...(COND_PH.has(col.id) ? [t(`baro.eqmap.cond.${col.id}`)] : [])];

/** The tooltip's lines for a cell (§5: value · rolls · seen · Wilson interval). */
export function tipOf(row: Line, col: Line, c: Cell | undefined): string[] {
  const head = `${row.label ?? row.id} · ${t(`baro.eqmap.ph.${col.id}`)}`;
  if (!c || c.state === 'none') return [head, t('baro.eqmap.tip.none')];
  if (c.state === 'pending') return [head, t('baro.eqmap.tip.pending', { n: c.n })];
  if (c.state === 'short') return [head, t('baro.eqmap.tip.short', { seen: c.seen ?? 0, n: c.n }), ...denomLine(c)];
  return [head, t('baro.eqmap.tip.share', { hit: c.hit ?? 0, seen: c.seen ?? 0, v: pct(c.v) }), ...denomLine(c), t('baro.eqmap.tip.ci', { lo: pct(c.lo), hi: pct(c.hi), n: c.n }),
    ...(c.trend ? [t('baro.eqmap.tip.trend')] : [])];
}

export function EqmapBody({ resolved, opt, setOpt, win, fence, report, tip, menu, look, open, lead, view: wv, pick, pickMany }: BodyProps) {
  const root = resolved.units[0]?.ref.root ?? '';
  const q = useMemo<Question | null>(() => (root ? mapQuestion(root, resolved.key, fence, { kind: 'A' }) : null), [root, resolved.key, fence]);
  const r = useResult(win, q, 'grid');
  const ans = (r.cell?.data ?? null) as Answer | null;
  const data = useMemo<GridData | null>(() => (ans ? {
    rows: ans.map.rows, cols: ans.map.cols.map((c) => ({ ...c, label: t(`baro.eqmap.head.${c.id}`) })), cells: ans.map.cells,
  } : null), [ans]);
  const view = useMemo(() => viewOf(opt), [opt]);
  // the head: '계산 a / b' while the L1 job runs · the period with its ×
  const p = periodLine(periodOf(fence));
  const l1 = ans?.l1;
  const own = l1 && l1.done < l1.total ? t('baro.eqmap.line.l1', { a: l1.done.toLocaleString(), b: l1.total.toLocaleString() }) : null;
  // (S7-29 §3 ②: nothing picked — the data set whole: said so)
  const whole = resolved.units.length > 0 && resolved.units.every((u) => u.from.some((f) => f.kind === 'dataset')) ? t('baro.eqmap.line.whole', { n: resolved.units.length }) : null;
  useEffect(() => { report?.({ line: [whole, own, p].filter(Boolean).join(' · ') || null, lineClear: p ? PERIOD_CLEAR : null }); }, [whole, own, p]); // eslint-disable-line react-hooks/exhaustive-deps
  const eqRef = (id: string): TargetRef => ({ root, kind: 'eq', id });
  // U-175: the cause ledger's verdict a row (a chip) · its phenomena's cells (a ring) · pressed → the cause window on its rolls
  const { verdict: verdictCol, rings } = useCauseMarks(ans?.cause, root, pick, open, undefined, lead, pickMany);
  // (걸음 4-3 · 설계 §8: a cell entered → 현상 지도 B of that phenomenon for the same target — one step at a time: A → B → the matrix)
  const enterB = (ph: string) => { if (!PH7.includes(ph) || !open) return; setOpt('colour', ph); setTimeout(() => open('eqmapb'), 0); };
  // (3-4: a row picked IN the map is the map's own choice — never the set's pick: the map follows the set, so picking an
  //  equipment there would shrink the map to it. Ctrl adds · a plain click picks one · the menu on a picked row acts on all)
  // (rc5 #3: the rows and the cell pressed are the window's view — the detail pane's '선택 항목' reads them)
  const sel = (wv.get('eqmap.sel') as string[] | undefined) ?? [];
  const setSel = (f: (s: string[]) => string[]) => wv.set('eqmap.sel', f(sel));
  const cellAt = (wv.get('eqmap.cell') as { row: string; col: string } | null | undefined) ?? null; // (걸음 6: the card's cell)
  const setCellAt = (c: { row: string; col: string } | null) => wv.set('eqmap.cell', c);
  const onPick = (h: GridHit, m: { ctrl: boolean; shift: boolean }) => {
    if (h.kind === 'col') return; // (a phenomenon is not a target)
    if (h.kind === 'cell' && !m.ctrl) { setCellAt({ row: h.row, col: h.col }); carryCell(root, h.row, null, h.col); } // (U-181: the cell's meaning carried)
    if (h.kind === 'row' && !m.ctrl) clearCarry(); // (a row head: the equipment only)
    setSel((s) => (m.ctrl ? (s.includes(h.row) ? s.filter((x) => x !== h.row) : s.concat(h.row)) : [h.row]));
    if (!m.ctrl) lead?.({ root, kind: 'eq', id: h.row }); // (rc5 #2: the row pressed — the frame's '지금 묶음')
  };
  const onMenu = (at: GridMenu, x: number, y: number) => {
    const rows = at.place === 'cell' && sel.includes(at.rows[0]) ? sel : at.rows; // (a picked row's cell: the picked ones — as the head's menu)
    const refs = rows.map(eqRef);
    if (at.place === 'cell' && at.cols[0]) carryCell(root, at.rows[0], null, at.cols[0]); else if (at.place === 'row') clearCarry(); // (U-181: its 넘기기 carries the cell's meaning)
    menu({ place: at.place, ref: refs[0] ?? null, refs }, x, y); // (the grid's places — the lines that name them: 거르기 ▸ 이 설비들로 · 빼고 (3-4))
  };
  const hi = useMemo(() => {
    let m = 0;
    if (data) for (const k of Object.keys(data.cells)) { const v = data.cells[k].v; if (v != null && v > m) m = v; }
    return Math.max(0.1, m);
  }, [data]);
  return (
    <div className="baro-eqmap-body" data-testid="eqmap-body" data-ds={root} data-l1={l1 ? `${l1.done}/${l1.total}` : ''}
      style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', padding: 8, gap: 6 }}>
      <DispLine root={root} />{/* (검토 S7-165c 라 · 마: equipments with no computed layer values — said, not an empty map) */}
      {/* (U-201 ①: the labels' progress — this target's a / b and the whole · 검토 S8-17 §5: its place kept from the start — the line
          comes ~1 s after the map and, when a setting or a new build makes rolls stale, used to push the map 51 px down under the pointer) */}
      <div data-testid="eqmap-calc-slot" style={{ flex: 'none', minHeight: CALC_SLOT }}><CalcLine root={root} own={l1 ?? null} testid="eqmap-calc" /></div>
      {data && <Legend hi={hi} />}
      <div style={{ flex: 1, minHeight: 0 }}>
        {data && <EqGrid data={data} view={view} colGlyph={(c) => (c !== 'other' && PHENOMENA.includes(c) ? { set: 'ph', k: c } : null)} /* (U-186 ① #1) */ colTip={colTipOf} label={t('baro.kind.eqmap')} picked={{ rows: sel, cells: cellAt ? [`${cellAt.row}|${cellAt.col}`] : [] }} onPick={onPick} onMenu={onMenu} tip={tip} tipLines={tipOf} band={BAND}
          verdict={verdictCol} rings={rings}
          onDouble={(h) => { if (h.kind === 'cell') enterB(h.col); else if (h.kind === 'row') look(eqRef(h.row)); }} onEnter={(h) => { if (h.kind === 'cell') enterB(h.col); }} />}
      </div>
      {cellAt && data && PH7.includes(cellAt.col) && <CellCard root={root} target={resolved.key} fence={fence} win={win} eq={cellAt.row} ph={cellAt.col}
        cell={data.cells[`${cellAt.row}|${cellAt.col}`]} look={look} />}
      <CellSay cell={r.cell} start={r.start} leave={r.leave} />
    </div>
  );
}

/** The rows' band (S7-30 §2 ①): the share of an equipment's rolls read in which any phenomenon came out. */
const BAND = { title: t('baro.eqmap.band'), of: (l: Line) => (l.rows ? (l.any ?? 0) / l.rows : null),
  tip: (l: Line) => [`${l.id} · ${t('baro.eqmap.band')}`, t('baro.eqmap.band.tip', { any: l.any ?? 0, rows: l.rows ?? 0 })] };

/** The legend (U-155 — under the head; S7_차례1_걸음0 §5 · S7-30 §2 ③): the colour and its scale bright; a cell · the states ·
 *  what the period counts · '함께 나온다 ≠ 때문이다' in its [?]. */
function Legend({ hi }: { hi: number }) {
  const stops = [0, 0.25, 0.5, 0.75, 1].map((f) => `${seq(floor() + (1 - floor()) * f, 0, 1)} ${f * 100}%`).join(', ');
  return (
    <div className="small baro-eqmap-legend" data-testid="eqmap-legend" data-hi={hi.toFixed(3)} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 12px' }}>
      <span>{t('baro.eqmap.legend.colour')}</span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        0 %<span aria-hidden style={{ display: 'inline-block', width: 96, height: 10, background: `linear-gradient(to right, ${stops})` }} />{pct(hi)}
      </span>
      <span className="muted" data-testid="eqmap-legend-help" style={{ cursor: 'help' }}
        title={[t('baro.eqmap.legend.cell'), t('baro.eqmap.legend.states'), t('baro.eqmap.legend.period'), t('baro.eqmap.legend.help'), t('baro.eqmap.legend.cause')].join('\n')}>[?]</span>
    </div>
  );
}

/** rc5 #3 (S7_설비원인 §1 — 현상 지도의 세 탭): the same question as the body (the store answers once). */
function useMap(p: BodyProps): GridData | null {
  const root = p.resolved.units[0]?.ref.root ?? '';
  const q = useMemo<Question | null>(() => (root ? mapQuestion(root, p.resolved.key, p.fence, { kind: 'A' }) : null), [root, p.resolved.key, p.fence]);
  return ((useResult(p.win, q, 'grid').cell?.data ?? null) as Answer | null)?.map ?? null;
}
const phName = (c: string) => t(`baro.eqmap.ph.${c}`);
/** '선택 항목': the cell pressed — its numbers (the tooltip's) · the rows pressed — each one's phenomena with a share. */
export function EqmapPicked(p: BodyProps) {
  const d = useMap(p);
  const sel = (p.view.get('eqmap.sel') as string[] | undefined) ?? [];
  const at = (p.view.get('eqmap.cell') as { row: string; col: string } | null | undefined) ?? null;
  if (!d) return null;
  const rows = sel.filter((r) => d.rows.some((x) => x.id === r));
  if (!rows.length) return <div className="t-body muted" style={{ padding: '0 12px' }} data-testid="eqmap-picked" data-n={0}>{t('baro.eqmap.pickHint')}</div>;
  const out: [string, string][] = [];
  const cell = at && rows.includes(at.row) ? d.cells[`${at.row}|${at.col}`] : undefined;
  if (at && cell) { const [head, ...more] = tipOf(d.rows.find((x) => x.id === at.row)!, { id: at.col }, cell); out.push([t('baro.eqmap.p.cell'), head], ...more.map((m) => ['', m] as [string, string])); }
  const lines = rows.slice(0, 12).map((r) => { // (rc10 N5 · U-187: each row's words led by a bar on the map's scale)
    const hits = d.cols.map((c) => ({ c: c.id, x: d.cells[`${r}|${c.id}`] })).filter((h) => h.x && (h.x.state === 'some')).sort((a, b) => (b.x!.v ?? 0) - (a.x!.v ?? 0));
    return { id: r, items: hits.slice(0, 4).map((h) => ({ k: h.c, word: phName(h.c), v: h.x!.v ?? 0, trend: !!h.x!.trend })) };
  });
  return <div data-testid="eqmap-picked" data-n={rows.length} data-cell={at && cell ? `${at.row}|${at.col}` : ''}>{out.length > 0 && <DetailRows rows={out} />}
    <PickedBars lines={lines} hi={mapHi(d.cells)} testid="eqmap-pbars" none={t('baro.eqmap.p.nothing')} /></div>;
}
/** '결과' (rc10 #19 · 차례 23): per phenomenon one row — a small bar = the highest equipment's share (one scale: the map's colour
 *  scale end, its colour the map's) with that equipment and value beside it (the row's one word line) · under the bar the
 *  phenomenon's cells by state as a strip (its counts in the balloons) · a key of the states with their totals · '읽는 법' one
 *  line. The same counts and picks the words were made of (eqResultPics.phRows — nothing new). */
const PH_W = 72, ST_FILL: Record<string, string> = { pending: 'none', none: 'none' };
export function EqmapResult(p: BodyProps) {
  const d = useMap(p);
  if (!d) return null;
  const ph = phRows(d.rows, d.cols, d.cells), hi = mapHi(d.cells), fl = floor();
  const tot = ST_ORDER.map((_, i) => ph.reduce((a, r) => a + r.st[i], 0));
  const stFill = (k: string) => ST_FILL[k] ?? (k === 'some' ? seq(fl + (1 - fl) * 0.6, 0, 1) : k === 'zero' ? ZERO() : 'url(#eqmap-r-hatch)');
  const stStroke = (k: string) => (k === 'pending' || k === 'none' ? color('text-3') : 'var(--surface-1)');
  return (
    <div data-testid="eqmap-result" data-rows={d.rows.length} data-cells={Object.keys(d.cells).length} data-hi={hi} style={{ margin: '4px 12px' }}>
      <svg width={0} height={0} style={{ position: 'absolute' }} aria-hidden><defs><pattern id="eqmap-r-hatch" width={4} height={4} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1={0} y1={0} x2={0} y2={4} stroke={color('text-2')} strokeWidth={1.5} /></pattern></defs></svg>
      <div style={{ display: 'grid', gridTemplateColumns: `minmax(0, max-content) ${PH_W}px minmax(0, max-content)`, columnGap: 6, rowGap: 4, alignItems: 'center' }}>
        {ph.map((r) => { const segs = bandSegs(r.st, PH_W), bw = r.top ? Math.max(1, (r.top.v / hi) * PH_W) : 0; return [
          <span key={`n${r.ph}`} className="t-label" title={phName(r.ph)} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t(`baro.eqmap.head.${r.ph}`)}</span>,
          <svg key={`s${r.ph}`} width={PH_W} height={20} data-testid="eqmap-r-ph" data-ph={r.ph} data-n={r.n} data-eq={r.top?.eq ?? ''} data-v={r.top?.v ?? ''} data-w={PH_W} style={{ display: 'block' }}>
            <title>{r.n ? t('baro.eqmap.r.ph', { n: r.n, eq: r.top!.eq, v: pct(r.top!.v) }) : t('baro.eqmap.p.nothing')}</title>
            <rect x={0} y={1} width={PH_W} height={9} fill="none" stroke={color('stroke-2')} strokeWidth={0.5} />
            {r.top && <rect data-testid="eqmap-r-top" x={0} y={1} width={bw} height={9} fill={seq(fl + (1 - fl) * Math.min(1, r.top.v / hi), 0, 1)} />}
            {ST_ORDER.map((k, i) => (segs[i].w > 0 ? <rect key={k} data-testid="eqmap-r-st" data-state={k} data-v={r.st[i]} x={segs[i].x + 0.5} y={13} width={Math.max(0.5, segs[i].w - 1)} height={6}
              fill={stFill(k)} stroke={stStroke(k)} strokeWidth={k === 'pending' || k === 'none' ? 0.75 : 0} strokeDasharray={k === 'pending' ? '2 1.5' : undefined}>
              <title>{`${phName(r.ph)} · ${t(`baro.eqmap.r.st.${k}`)} ${r.st[i]}`}</title></rect> : null))}
          </svg>,
          <span key={`v${r.ph}`} className="t-label" data-testid="eqmap-r-say" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
            title={r.n ? t('baro.eqmap.r.ph', { n: r.n, eq: r.top!.eq, v: pct(r.top!.v) }) : undefined}>{r.top ? `${r.top.eq} ${pct(r.top.v)}` : '—'}</span>]; })}
      </div>
      <div className="t-label" style={{ display: 'flex', flexWrap: 'wrap', columnGap: 10, marginTop: 4 }}>
        {ST_ORDER.map((k, i) => (tot[i] > 0 ? <span key={k} data-testid="eqmap-r-key" data-state={k} data-v={tot[i]} style={{ whiteSpace: 'nowrap' }}>
          <svg width={10} height={9} aria-hidden style={{ marginRight: 4, verticalAlign: 'baseline' }}><rect x={0.5} y={0.5} width={9} height={8} fill={stFill(k)} stroke={stStroke(k)} strokeWidth={k === 'pending' || k === 'none' ? 0.75 : 0} strokeDasharray={k === 'pending' ? '2 1.5' : undefined} /></svg>
          {t(`baro.eqmap.r.st.${k}`)} {tot[i]}</span> : null))}
      </div>
      <div className="t-label muted" data-testid="eqmap-r-read" style={{ marginTop: 2 }}>{t('baro.eqmap.r.read', { hi: pct(hi) })}</div>
    </div>);
}
