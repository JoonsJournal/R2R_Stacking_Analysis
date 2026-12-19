// The frame's words for a window's result cell (ARCH_04 6.4 — stage 4 차례 4 걸음 7): changing (the old picture veiled) ·
// waiting (how far — the stage · n / N · the time left · the queue — and [기다리지 않기]) · stale (a band and
// [다시 계산] — the picture stays) · failed · stopped ([다시 계산]) · a long one not asked yet ([계산]). The window
// writes none of these.
import { useEffect, useState } from 'react';
import type { Cell, Job } from '../results/types';
import { nOfN, t } from '../terms';
import { Icon } from './Icon';

// F4 (S5_진행_걸음0 · its Fable read): every wait over 1 s says its seconds (from when the question went out — a job: from
// its own start on the server, so a reload or a second browser window counts right); a job that knows its stages draws a
// meter (how far) and the stage; any other wait a moving meter. Over 60 s: "오래 걸립니다". The clock is this part's own —
// the store is not told every second.
const SHOW_MS = 1000;
const LONG_S = 60;
function useSeconds(from: number | undefined): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (from == null) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [from]);
  if (from == null || now - from < SHOW_MS) return null;
  return Math.floor((now - from) / 1000);
}
/** How far a job is (0 … 1) — its fraction, else n / N; null: not known (a moving meter). */
const farOf = (j: Job | undefined): number | null => (j?.fraction != null ? j.fraction : j?.total ? Math.min(1, (j.n ?? 0) / j.total) : null);
function Meter({ part }: { part: number | null }) {
  return (
    <span className={`core-cell-meter${part == null ? ' moving' : ''}`} role="progressbar" aria-valuemin={0} aria-valuemax={100}
      aria-valuenow={part == null ? undefined : Math.round(part * 100)} data-testid="cell-meter">
      <span style={part == null ? undefined : { width: `${Math.round(part * 100)}%` }} /></span>
  );
}
/** A failed cell's reason in words (rc10 S8-27d ④: the screen said the store's key — '계산하지 못함 — wrongRoot'): a known key →
 *  its words · an unknown key (one word, no space) → '—' · the server's own message (a sentence — '500 /x') stays. */
const WHY: Record<string, string> = { wrongRoot: 'core.cell.why.wrongRoot', failed: 'core.cell.why.failed', restarted: 'core.cell.restarted', stopped: 'core.cell.cancelled' };
export const cellWhy = (why: string | null | undefined): string => (!why ? '—' : WHY[why] ? t(WHY[why]) : /^[A-Za-z][\w.-]*$/.test(why) ? '—' : why);
const failedWords = (why: string | null | undefined) => (why === 'restarted' ? t('core.cell.restarted') : t('core.cell.failed', { why: cellWhy(why) }));
const secs = (n: number) => t('core.cell.seconds', { n });
/** The time left (s): the server's, else from how far it is and how long it has run (past a tenth — before, too unsteady). */
const leftOf = (j: Job): number | null => (j.etaS != null ? j.etaS
  : j.fraction != null && j.fraction > 0.1 && j.fraction < 1 && j.elapsedS != null ? (j.elapsedS * (1 - j.fraction)) / j.fraction : null);

const left = (s: number) => t(s >= 90 ? 'core.jobs.leftMin' : 'core.jobs.leftSec', { n: s >= 90 ? Math.round(s / 60) : Math.max(1, Math.round(s)) });

export function CellSay({ cell, start, leave }: { cell: Cell | null; start: () => void; leave: () => void }) {
  const s = useSeconds(cell && (cell.state === 'changing' || cell.state === 'waiting') ? cell.asked ?? cell.since : undefined);
  if (!cell || cell.state === 'ready' || (cell.state === 'none' && !cell.offer)) return null;
  if (cell.state === 'changing') {
    return (
      <div className="core-veil" data-cell="changing"><span className="t-body">{t('core.win.changing')}{s != null ? ` · ${secs(s)}` : ''}</span>
        {s != null && <Meter part={null} />}</div>
    );
  }
  if (cell.state === 'stale') {
    return (
      <div className="core-stale-band core-cell-band t-body" data-cell="stale">{t('core.cell.stale')}
        <button type="button" className="core-link t-body" onClick={start}>{t('core.win.recalc')}</button></div>
    );
  }
  if (cell.state === 'waiting') {
    const j = cell.job;
    const far = j ? (j.status === 'queued' ? t('core.status.waiting', { n: j.ahead ?? 0 })
      : [j.stage, j.total ? nOfN(j.n ?? 0, j.total) : null, leftOf(j) != null ? left(leftOf(j)!) : null].filter(Boolean).join(' · ')) : '';
    return (
      <div className="core-say t-body" data-cell="waiting" data-seconds={s ?? ''}>
        <span className="core-say-line1"><Icon name="s-wait" size={20} />{t('core.cell.waiting')}{s != null ? ` · ${secs(s)}` : ''}</span>
        {(s != null || j) && <Meter part={j?.status === 'queued' ? null : farOf(j)} />}
        {far && <span className="t-label core-cell-far">{far}</span>}
        {s != null && s >= LONG_S && <span className="t-label core-cell-far" data-testid="cell-long">{t('core.cell.long')}</span>}
        {j && <button type="button" className="core-link t-body" onClick={leave}>{t(cell.alone ? 'core.cell.stop' : 'core.cell.noWait')}</button>}
      </div>
    );
  }
  const failed = cell.state === 'failed' || cell.state === 'cancelled';
  return (
    <div className={`core-say t-body${failed ? ' warn' : ''}`} data-cell={cell.state}>
      <span className="core-say-line1"><Icon name={failed ? 's-warn' : 's-info'} size={20} />
        {cell.state === 'failed' ? failedWords(cell.why)
          : cell.state === 'cancelled' ? t('core.cell.cancelled') : t('core.cell.offer')}</span>
      <button type="button" className="core-btn t-body" onClick={start}>{t(failed ? 'core.win.recalc' : 'core.cell.start')}</button>
    </div>
  );
}

/** The same words in one line, for a part of a window (a result under the main one — the run chart's diagnosis line):
 *  `label` says which (the app's word). Nothing when it is there. */
export function CellLine({ cell, label, start, leave }: { cell: Cell | null; label: string; start: () => void; leave: () => void }) {
  const s = useSeconds(cell && (cell.state === 'changing' || cell.state === 'waiting') ? cell.asked ?? cell.since : undefined);
  if (!cell || cell.state === 'ready') return null;
  const j = cell.job;
  const far = cell.state === 'waiting' && j ? (j.status === 'queued' ? t('core.status.waiting', { n: j.ahead ?? 0 })
    : [j.stage, j.total ? nOfN(j.n ?? 0, j.total) : null, leftOf(j) != null ? left(leftOf(j)!) : null].filter(Boolean).join(' · ')) : '';
  const words = cell.state === 'waiting' ? t('core.cell.waiting') : cell.state === 'changing' ? t('core.win.changing')
    : cell.state === 'stale' ? t('core.cell.stale') : cell.state === 'failed' ? failedWords(cell.why)
      : cell.state === 'cancelled' ? t('core.cell.cancelled') : t('core.cell.offer');
  const again = cell.state === 'failed' || cell.state === 'cancelled' || cell.state === 'stale' || cell.state === 'none';
  return (
    <div className={`core-cell-line t-body${cell.state === 'failed' ? ' warn' : ''}`} data-cell={cell.state} role="status">
      <span className="t-value">{label}</span><span className="core-ellipsis">{words}{far ? ` · ${far}` : ''}{s != null ? ` · ${secs(s)}` : ''}</span>
      {s != null && <Meter part={cell.state === 'waiting' && j?.status !== 'queued' ? farOf(j) : null} />}
      {cell.state === 'waiting' && j && <button type="button" className="core-link t-body" onClick={leave}>{t('core.cell.noWait')}</button>}
      {again && <button type="button" className="core-link t-body" onClick={start}>{t(cell.state === 'none' ? 'core.cell.start' : 'core.win.recalc')}</button>}
    </div>
  );
}
