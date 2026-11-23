// The frame's words for a window's result cell (ARCH_04 6.4 — stage 4 차례 4 걸음 7): changing (the old picture veiled) ·
// waiting (how far — the stage · n / N · the time left · the queue — and [기다리지 않기]) · stale (a band and
// [다시 계산] — the picture stays) · failed · stopped ([다시 계산]) · a long one not asked yet ([계산]). The window
// writes none of these.
import type { Cell } from '../results/types';
import { nOfN, t } from '../terms';
import { Icon } from './Icon';

const left = (s: number) => t(s >= 90 ? 'core.jobs.leftMin' : 'core.jobs.leftSec', { n: s >= 90 ? Math.round(s / 60) : Math.max(1, Math.round(s)) });

export function CellSay({ cell, start, leave }: { cell: Cell | null; start: () => void; leave: () => void }) {
  if (!cell || cell.state === 'ready' || (cell.state === 'none' && !cell.offer)) return null;
  if (cell.state === 'changing') return <div className="core-veil" data-cell="changing"><span className="t-body">{t('core.win.changing')}</span></div>;
  if (cell.state === 'stale') {
    return (
      <div className="core-stale-band core-cell-band t-body" data-cell="stale">{t('core.cell.stale')}
        <button type="button" className="core-link t-body" onClick={start}>{t('core.win.recalc')}</button></div>
    );
  }
  if (cell.state === 'waiting') {
    const j = cell.job;
    const far = j ? (j.status === 'queued' ? t('core.status.waiting', { n: j.ahead ?? 0 })
      : [j.stage, j.total ? nOfN(j.n ?? 0, j.total) : null, j.etaS != null ? left(j.etaS) : null].filter(Boolean).join(' · ')) : '';
    return (
      <div className="core-say t-body" data-cell="waiting">
        <span className="core-say-line1"><Icon name="s-wait" size={20} />{t('core.cell.waiting')}</span>
        {far && <span className="t-label core-cell-far">{far}</span>}
        {j && <button type="button" className="core-link t-body" onClick={leave}>{t('core.cell.noWait')}</button>}
      </div>
    );
  }
  const failed = cell.state === 'failed' || cell.state === 'cancelled';
  return (
    <div className={`core-say t-body${failed ? ' warn' : ''}`} data-cell={cell.state}>
      <span className="core-say-line1"><Icon name={failed ? 's-warn' : 's-info'} size={20} />
        {cell.state === 'failed' ? (cell.why === 'restarted' ? t('core.cell.restarted') : t('core.cell.failed', { why: cell.why ?? '' }))
          : cell.state === 'cancelled' ? t('core.cell.cancelled') : t('core.cell.offer')}</span>
      <button type="button" className="core-btn t-body" onClick={start}>{t(failed ? 'core.win.recalc' : 'core.cell.start')}</button>
    </div>
  );
}

/** The same words in one line, for a part of a window (a result under the main one — the run chart's diagnosis line):
 *  `label` says which (the app's word). Nothing when it is there. */
export function CellLine({ cell, label, start, leave }: { cell: Cell | null; label: string; start: () => void; leave: () => void }) {
  if (!cell || cell.state === 'ready') return null;
  const j = cell.job;
  const far = cell.state === 'waiting' && j ? (j.status === 'queued' ? t('core.status.waiting', { n: j.ahead ?? 0 })
    : [j.stage, j.total ? nOfN(j.n ?? 0, j.total) : null, j.etaS != null ? left(j.etaS) : null].filter(Boolean).join(' · ')) : '';
  const words = cell.state === 'waiting' ? t('core.cell.waiting') : cell.state === 'changing' ? t('core.win.changing')
    : cell.state === 'stale' ? t('core.cell.stale') : cell.state === 'failed' ? (cell.why === 'restarted' ? t('core.cell.restarted') : t('core.cell.failed', { why: cell.why ?? '' }))
      : cell.state === 'cancelled' ? t('core.cell.cancelled') : t('core.cell.offer');
  const again = cell.state === 'failed' || cell.state === 'cancelled' || cell.state === 'stale' || cell.state === 'none';
  return (
    <div className={`core-cell-line t-body${cell.state === 'failed' ? ' warn' : ''}`} data-cell={cell.state} role="status">
      <span className="t-value">{label}</span><span className="core-ellipsis">{words}{far ? ` · ${far}` : ''}</span>
      {cell.state === 'waiting' && j && <button type="button" className="core-link t-body" onClick={leave}>{t('core.cell.noWait')}</button>}
      {again && <button type="button" className="core-link t-body" onClick={start}>{t(cell.state === 'none' ? 'core.cell.start' : 'core.win.recalc')}</button>}
    </div>
  );
}
