// 7단계 차례 2 걸음 4 (S7_차례2_걸음0_순위_기여 · 검토 S7-41a §2-2 · D2 8.6): 레벨 기여 — for each index, one 100 % bar in
// four parts counted in order: between equipment / between models within an equipment / between rolls / between bars of a
// roll. Under it what to weigh them by: equipment with one model only (their model part is in the equipment part) and the
// median rolls per equipment × model · bars per roll (small groups inflate the 'between' parts). The data set whole at
// first; the explorer's pick narrows the bars counted.
import { MATRIX_METRIC, setOptCarry } from './optCarry';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useResult, type Question } from '../core/results';
import { DetailRows } from '../core/frame';
import { color, theme } from '../core/style/theme';
import { t } from '../core/terms';
import type { BodyProps } from '../core/windows/kind';
import type { Analysis } from './server';

export type Levels = { rows: { index: string; eq: number; model: number; roll: number; bar: number; n: number }[]; n_bars: number; n_eq: number; one_model: number; rolls_per_cell: number; bars_per_roll: number };
export const EQVIEW_LEVELS: Analysis = { url: (q) => { const e = Array.isArray(q.cond?.eqs) ? (q.cond!.eqs as string[]).join(',') : ''; return `/eqview/levels${e ? `?${new URLSearchParams({ eqs: e })}` : ''}`; } };
export function levelsQuestion(root: string, target: string, eqs: string[]): Question {
  return { what: 'eqview.levels', root, target, cond: eqs.length ? { eqs } : {} };
}
export const PARTS = ['eq', 'model', 'roll', 'bar'] as const;
const PART_COLOR: Record<(typeof PARTS)[number], string> = { eq: 'accent', model: 'rank-2', roll: 'rank-4', bar: 'stroke-3' };

export function EqlevelsBody({ resolved, win, view }: BodyProps) {
  const th = theme();
  const root = resolved.units[0]?.ref.root ?? '';
  const whole = resolved.units.every((u) => u.from.some((f) => f.kind === 'dataset'));
  const eqKey = whole ? '' : resolved.units.map((u) => u.ref.id).join(',');
  const q = useMemo(() => (root ? levelsQuestion(root, resolved.key, eqKey ? eqKey.split(',') : []) : null), [root, resolved.key, eqKey]);
  const r = useResult(win, q, 'sum');
  const d = (r.cell?.data ?? null) as Levels | null;
  const col = (n: string) => color(n, th);
  // (rc5 #3: the row pressed is the window's view — the detail pane's '선택 항목' reads it)
  const picked = (view.get('eqlevels.picked') as string | null | undefined) ?? null;
  const box = useRef<HTMLDivElement>(null);
  const [bw, setBw] = useState(720);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setBw(el.clientWidth)); ro.observe(el); return () => ro.disconnect(); }, [!!d, d?.rows.length]); // (S7-43 §1: the bars about half the window)
  if (!d) return <div className="small muted" data-testid="eqlevels-body" style={{ padding: 12 }}>{t('baro.eqlevels.loading')}</div>;
  if (!d.rows.length) return <div className="small" data-testid="eqlevels-body" data-n="0" style={{ padding: 12 }}>{t('baro.eqlevels.none', { n: d.n_bars })}</div>;
  const W = Math.max(360, Math.round(bw * 0.5));
  return (
    <div ref={box} className="small" data-testid="eqlevels-body" data-n={d.rows.length} data-bar-w={W} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 10 }}>
      <div className="row" style={{ gap: 12, marginBottom: 6 }} data-testid="eqlevels-legend">
        {PARTS.map((p) => <span key={p} className="row" style={{ gap: 4, alignItems: 'center' }}><i aria-hidden style={{ display: 'inline-block', width: 12, height: 10, background: col(PART_COLOR[p]) }} />{t(`baro.eqlevels.part.${p}`)}</span>)}
      </div>
      <table style={{ borderCollapse: 'collapse' }}><tbody>
        {d.rows.map((row) => { let x = 0; return (
          <tr key={row.index} data-testid="eqlevels-row" data-index={row.index} data-eq={row.eq.toFixed(1)} data-picked={picked === row.index ? 1 : 0}
            onClick={() => { view.set('eqlevels.picked', picked === row.index ? null : row.index); const m = MATRIX_METRIC[row.index]; if (m && picked !== row.index) setOptCarry({ kinds: ['rollmatrix'], opts: { metric: m }, from: t('baro.kind.eqlevels'), what: t(`baro.eqlevels.idx.${row.index}`) }); }} /* (E12: the index → the roll matrix opened next) */ style={{ cursor: 'pointer', background: picked === row.index ? col('surface-2') : undefined }}>
            <td style={{ paddingRight: 8, whiteSpace: 'nowrap', color: col('text-2') }}>{t(`baro.eqlevels.idx.${row.index}`)}</td>
            <td><svg width={W} height={14} aria-label={t(`baro.eqlevels.idx.${row.index}`)}>
              {PARTS.map((p) => { const w = (row[p] / 100) * W, x0 = x; x += w; return (<g key={p}><rect x={x0} y={1} width={Math.max(0, w)} height={12} fill={col(PART_COLOR[p])}><title>{`${t(`baro.eqlevels.part.${p}`)} ${row[p].toFixed(0)} %`}</title></rect>
                {w >= 30 && <text x={x0 + w / 2} y={11} fontSize={10} textAnchor="middle" fill={col('surface-0')} data-testid="eqlevels-num">{row[p].toFixed(0)}</text>}</g>); })}
            </svg></td>
            <td style={{ paddingLeft: 8, whiteSpace: 'nowrap', color: col('text-3') }}>bar {row.n.toLocaleString()}</td>
          </tr>); })}
      </tbody></table>
      <div data-testid="eqlevels-note" style={{ marginTop: 8, color: col('text-2') }}>
        {t('baro.eqlevels.note.order', { one: d.one_model.toFixed(0) })}<br />
        {t('baro.eqlevels.note.small', { r: d.rolls_per_cell, b: d.bars_per_roll })}
      </div>
    </div>
  );
}

/** rc5 #3 (S7_설비원인 §1 — 레벨 기여의 세 탭): the same question as the body (the frame tags the part's key — S7-75 §2). */
function useLevels(p: BodyProps): Levels | null {
  const root = p.resolved.units[0]?.ref.root ?? '';
  const whole = p.resolved.units.every((u) => u.from.some((f) => f.kind === 'dataset'));
  const eqKey = whole ? '' : p.resolved.units.map((u) => u.ref.id).join(',');
  const q = useMemo(() => (root ? levelsQuestion(root, p.resolved.key, eqKey ? eqKey.split(',') : []) : null), [root, p.resolved.key, eqKey]);
  return (useResult(p.win, q, 'sum').cell?.data ?? null) as Levels | null;
}
const biggest = (row: Levels['rows'][number]) => PARTS.reduce((a, b) => (row[b] > row[a] ? b : a), PARTS[0]);
/** '선택 항목': the pressed index — the four levels' shares · the largest · its bars. */
export function EqlevelsPicked(p: BodyProps) {
  const d = useLevels(p);
  const k = (p.view.get('eqlevels.picked') as string | null | undefined) ?? null;
  if (!d) return null;
  const row = k ? d.rows.find((r) => r.index === k) : null;
  if (!row) return <div className="t-body muted" style={{ padding: '0 12px' }} data-testid="eqlevels-picked" data-index="">{t('baro.eqlevels.pickHint')}</div>;
  const rows: [string, string][] = [
    [t('baro.relation.p.y'), t(`baro.eqlevels.idx.${row.index}`)],
    ...PARTS.map((x) => [t(`baro.eqlevels.part.${x}`), `${row[x].toFixed(0)} %`] as [string, string]),
    [t('baro.eqlevels.p.big'), t(`baro.eqlevels.part.${biggest(row)}`)],
    [t('baro.relation.r.data'), `bar ${row.n.toLocaleString()}`],
  ];
  return <div data-testid="eqlevels-picked" data-index={row.index} data-big={biggest(row)}><DetailRows rows={rows} /></div>;
}
/** '결과': per level, the indices where it is the largest · the data · the two notes. */
export function EqlevelsResult(p: BodyProps) {
  const d = useLevels(p);
  if (!d) return null;
  const by: Record<string, string[]> = {};
  for (const r of d.rows) (by[biggest(r)] ??= []).push(t(`baro.eqlevels.idx.${r.index}`));
  const rows: [string, string][] = [
    ...PARTS.map((x) => [t('baro.eqlevels.r.big', { p: t(`baro.eqlevels.part.${x}`) }), by[x]?.length ? `${by[x].length} — ${by[x].slice(0, 4).join(' · ')}${by[x].length > 4 ? ' …' : ''}` : '0'] as [string, string]),
    [t('baro.relation.r.data'), t('baro.eqlevels.r.data', { n: d.n_bars.toLocaleString(), e: d.n_eq, k: d.rows.length })],
  ];
  return <div data-testid="eqlevels-result" data-n={d.rows.length}><DetailRows rows={rows} /></div>;
}
