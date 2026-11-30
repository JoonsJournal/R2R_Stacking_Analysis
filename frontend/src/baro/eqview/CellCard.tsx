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
  return (
    <div className="small baro-cell-card" data-testid="cell-card" data-n={a?.n ?? ''} data-hit={a?.hit ?? ''} style={{ maxHeight: 160, overflow: 'auto', borderTop: '1px solid var(--line, rgba(127,127,127,.3))', paddingTop: 4 }}>
      <div><b>{head}</b>{value ? ` — ${value}` : ''}</div>
      {a && <ol style={{ margin: '2px 0 0', paddingLeft: 18 }}>
        {a.rolls.map((x) => (
          <li key={x.roll}><button type="button" className="core-link small" data-roll={x.roll} title={t('baro.cell.look')}
            onClick={() => look({ root, kind: 'roll', id: `${eq}|${x.product}|${x.roll}` })}>{x.roll}</button>
            {` · ${x.t0.slice(5, 16).replace('T', ' ')} · ${model ? '' : `${x.product} · `}${t('baro.cell.bars', { n: x.n_bars })} · ${rollState(x)}${x.hit && x.v != null ? ` · ${t('baro.cell.size', { v: x.v.toFixed(2) })}` : ''}`}</li>))}
      </ol>}
    </div>
  );
}
