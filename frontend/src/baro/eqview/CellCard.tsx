// 7단계 차례 1 걸음 6 (S7_차례1_걸음0 §8 — 상세의 칸): a picked cell's card under the map — the cell's value with its
// interval (the map's own cell) and its rolls, newest first (backend /eqview/cell — the same rolls and counts): read or not,
// seen, came out, its size. A roll clicked → the detail pane looks at it (the frame's look — U-43); the grid steps one level
// at a time (A → B → the roll matrix), the card is where a roll is reached.
import { useMemo } from 'react';
import { useResult, type Question } from '../../core/results';
import { t } from '../../core/terms';
import type { Fence, TargetRef } from '../../core/targets/types';
import { periodOf } from '../period';
import type { Analysis } from '../server';
import type { Cell } from '../eqgrid/types';
import { cellGauge, rollMark, type RollMark } from './cellPics';
import { PLATE_OR } from '../../lib/cardPlate';

type Roll = { roll: string; product: string; t0: string; n_bars: number; read: boolean; seen: boolean; hit: boolean; v: number | null };
type Answer = { rolls: Roll[]; n: number; seen: number; hit: number };

export function cellQuestion(root: string, target: string, fence: Fence | undefined, eq: string, ph: string, model?: string): Question {
  const p = periodOf(fence ?? {});
  return { what: 'eqview.cell', root, target, cond: { eq, ph, ...(model ? { model } : {}), ...(p?.from ? { from: p.from } : {}), ...(p?.to ? { to: p.to } : {}) } };
}

export const EQVIEW_CELL: Analysis = {
  url: (q) => {
    const c = q.cond ?? {}, u = new URLSearchParams({ eq: String(c.eq), ph: String(c.ph) });
    if (c.model) u.set('model', String(c.model));
    if (c.from) u.set('from', String(c.from));
    if (c.to) u.set('to', String(c.to));
    return `/eqview/cell?${u}`;
  },
};

/** A roll's state in words. */
export const rollState = (r: Roll) => (!r.read ? t('baro.cell.roll.pending') : !r.seen ? t('baro.cell.roll.unseen') : r.hit ? t('baro.cell.roll.hit') : t('baro.cell.roll.none'));

export function CellCard({ root, target, fence, win, eq, ph, model, cell, look }: { root: string; target: string; fence: Fence; win: string; eq: string; ph: string; model?: string;
  cell?: Cell; look: (ref: TargetRef) => void }) {
  const q = useMemo(() => cellQuestion(root, target, fence, eq, ph, model), [root, target, fence, eq, ph, model]);
  const r = useResult(`${win}:cell`, q, 'cell');
  const a = (r.cell?.data ?? null) as Answer | null;
  const pct = (v?: number) => (v == null ? '–' : `${Math.round(v * 1000) / 10} %`);
  const head = `${eq}${model ? ` · ${model}` : ''} · ${t(`baro.eqmap.ph.${ph}`)}`;
  const value = cell && (cell.state === 'some' || cell.state === 'zero')
    ? t('baro.cell.value', { hit: cell.hit ?? 0, seen: cell.seen ?? 0, v: pct(cell.v), lo: pct(cell.lo), hi: pct(cell.hi) })
    : cell?.state === 'short' ? t('baro.eqmap.tip.short', { seen: cell.seen ?? 0, n: cell.n }) : '';
  const gauge = cell && (cell.state === 'some' || cell.state === 'zero') ? cellGauge(cell, CG_W) : null;
  return (
    <div className="small baro-cell-card" data-testid="cell-card" data-eq={eq} data-ph={ph} data-model={model ?? ''} data-n={a?.n ?? ''} data-hit={a?.hit ?? ''} style={{ fontSize: 12, maxHeight: 200, overflow: 'auto', borderTop: '1px solid var(--line, rgba(127,127,127,.3))', paddingTop: 4 }}>
      <div><b>{head}</b>{value && !gauge ? ` — ${value}` : ''}</div>
      {gauge && cell && <div data-testid="cell-card-gauge" data-v={cell.v ?? ''} data-lo={cell.lo ?? ''} data-hi={cell.hi ?? ''} data-w={CG_W} style={{ display: 'flex', alignItems: 'center', gap: 6 }} title={value}>
        <svg width={CG_W} height={14} style={{ flex: 'none' }} role="img" aria-label={value}>{/* (rc10 N4 · U-187: the cell's value as a gauge — the words in the balloon) */}
          <rect x={0} y={2} width={CG_W} height={10} rx={2} fill="currentColor" fillOpacity={0.15} />
          <rect data-testid="cell-card-gauge-fill" x={0} y={2} width={gauge.fill} height={10} rx={2} fill="var(--accent)" />
          {gauge.x1 != null && gauge.x2 != null && <g data-testid="cell-card-gauge-ci" data-x1={gauge.x1} data-x2={gauge.x2} stroke="var(--text-1)" strokeWidth={1.5}>
            <line x1={gauge.x1} x2={gauge.x2} y1={7} y2={7} /><line x1={gauge.x1} x2={gauge.x1} y1={3} y2={11} /><line x1={gauge.x2} x2={gauge.x2} y1={3} y2={11} /></g>}</svg>
        <span style={{ whiteSpace: 'nowrap' }}>{cell.hit ?? 0} / {cell.seen ?? 0} = {pct(cell.v)}</span></div>}
      {a && a.rolls.length > 0 && <div data-testid="cell-card-marks" style={{ display: 'flex', flexWrap: 'wrap', gap: 2, margin: '2px 0' }}>
        {a.rolls.map((x) => { const m = rollMark(x); return <span key={x.roll} data-testid="cell-card-mark" data-roll={x.roll} data-mark={m} title={`${x.roll} · ${rollState(x)}`} style={{ display: 'inline-flex' }}><RollDot m={m} /></span>; })}</div>}
      {gauge && <div className="muted" data-testid="cell-card-read">{t('baro.cell.read')}</div>}
      {a && <ol style={{ margin: '2px 0 0', paddingLeft: 18 }}>
        {a.rolls.map((x) => (
          <li key={x.roll}><button type="button" className="core-link small" data-roll={x.roll} title={t('baro.cell.look')}
            onClick={() => look({ root, kind: 'roll', id: `${eq}|${x.product}|${x.roll}` })}>{x.roll}</button>
            {` · ${x.t0.slice(5, 16).replace('T', ' ')} · ${model ? '' : `${x.product} · `}${t('baro.cell.bars', { n: x.n_bars })} · ${rollState(x)}${x.hit && x.v != null ? ` · ${t('baro.cell.size', { v: x.v.toFixed(2) })}` : ''}`}</li>))}
      </ol>}
    </div>
  );
}

const CG_W = 160;
/** rc10 N4: a roll's mark — filled = came out · ring = not · grey = not read yet · dash = not seen. */
function RollDot({ m }: { m: RollMark }) {
  if (m === 'unseen') return <span className="muted" style={{ width: 14, textAlign: 'center', fontSize: 12 }}>—</span>;
  return <svg width={14} height={14} aria-hidden="true"><circle cx={7} cy={7} r={5.5} fill={m === 'hit' ? PLATE_OR : m === 'pending' ? '#9AA3AF' : 'none'} fillOpacity={m === 'pending' ? 0.5 : 1}
    stroke={m === 'none' ? 'currentColor' : m === 'hit' ? PLATE_OR : '#9AA3AF'} strokeOpacity={m === 'none' ? 0.7 : 1} strokeWidth={1.4} /></svg>;
}
