// What covers the board (UI_08 4장 H-1 ~ H-10 · 2장 R-17 · R-27): the start panel (the app's cards · the last layouts'
// place) and a plain dialog (바뀐 것 · 정보). A `dialog` with its name and a named ✕; Esc (the frame's — on top first),
// ✕ and choosing close it.
import { useState, type ReactNode } from 'react';
import type { Job } from '../results/types';
import { Icon } from './Icon';
import { useOnTop } from './onTop';
import { offProps, tip } from './tipProps';
import { nOfN, t } from '../terms';

export function Dialog({ title, close, children, testid }: { title: string; close: () => void; children: ReactNode; testid?: string }) {
  useOnTop(true, close);
  return (
    <div className="core-cover" data-testid={testid ?? 'dialog'}>
      <section className="core-dialog" role="dialog" aria-modal="false" aria-label={title}>
        <header className="core-dialog-head">
          <span className="t-head core-grow">{title}</span>
          <button type="button" className="core-tbtn" aria-label={t('core.dialog.close', { what: title })} {...tip({ name: t('core.dialog.close', { what: title }), key: 'Esc' })}
            onClick={close} data-cmd="dialog.close"><Icon name="x" size={16} /></button>
        </header>
        <div className="core-dialog-body">{children}</div>
      </section>
    </div>
  );
}

export type StartCard = { id: string; text: string; one: string; icon: string; unit?: string; off?: string; badge?: string; run(): void };

export function StartPanel({ cards, close, recent }: { cards: StartCard[]; close: () => void; recent: ReactNode }) {
  return (
    <Dialog title={t('core.start.name')} close={close} testid="start">
      <div className="core-start-cards">
        {cards.map((c) => (
          <button key={c.id} type="button" className={`core-start-card${c.off ? ' off' : ''}`} data-card={c.id} aria-disabled={c.off ? true : undefined}
            {...tip({ name: c.text, off: c.off, note: c.badge })} onClick={() => { if (c.off) return; close(); c.run(); }}>
            <span className="core-start-icon" style={c.unit ? { color: `var(--${c.unit})` } : undefined}><Icon name={c.icon} size={32} /></span>
            <span className="t-strong">{c.text}</span>
            <span className="t-label">{c.off ?? c.one}</span>
            {c.badge && <span className="core-badge core-start-badge" aria-hidden="true"><Icon name="newwin" size={12} /></span>}
          </button>
        ))}
      </div>
      <div className="core-start-recent">{recent}</div>
    </Dialog>
  );
}

/** The server's jobs (review S4-32 · ARCH_04 6.6): each with its stage · how far · the time left · who waits, and
 *  [계산 중지…] — asked once more before it stops for everyone; a job that cannot be stopped keeps it off with why. */
export function JobList({ jobs, name, stop, actions }: { jobs: Job[]; name: (j: Job) => string; stop: (id: string) => void;
  /** The app's own buttons for a job (S4-25). */ actions?: (j: Job) => { id: string; term: string; run: () => void }[] }) {
  const [sure, setSure] = useState<string | null>(null);
  if (!jobs.length) return <p className="t-body core-jobs-none" data-testid="jobs-none">{t('core.jobs.none')}</p>;
  return (
    <ul className="core-jobs" data-testid="jobs">
      {jobs.map((j) => {
        const far = [j.stage, j.total ? nOfN(j.n ?? 0, j.total) : null, j.etaS != null ? t(j.etaS >= 90 ? 'core.jobs.leftMin' : 'core.jobs.leftSec', { n: j.etaS >= 90 ? Math.round(j.etaS / 60) : Math.max(1, Math.round(j.etaS)) }) : null,
          j.status === 'queued' ? t('core.status.waiting', { n: j.ahead ?? 0 }) : null].filter(Boolean).join(' · ');
        return (
          <li key={j.id} className="core-jobs-row" data-job={j.id} data-kind={j.kind ?? ''}>
            <span className="t-body core-ellipsis core-grow">{name(j)}<span className="t-label core-jobs-far">{far}</span></span>
            {(actions?.(j) ?? []).map((a) => <button key={a.id} type="button" className="core-btn t-body" data-cmd={a.id} onClick={a.run}>{t(a.term)}</button>)}
            {j.status === 'done' ? null : sure === j.id ? (
              <span className="core-jobs-sure t-body">{t('core.jobs.stopSure', { n: j.waiters ?? 0 })}
                <button type="button" className="core-btn t-body" data-cmd="jobs.stopYes" onClick={() => { setSure(null); stop(j.id); }}>{t('core.jobs.stopYes')}</button>
                <button type="button" className="core-link t-body" onClick={() => setSure(null)}>{t('core.jobs.stopNo')}</button></span>
            ) : (
              <button type="button" className="core-btn t-body" data-cmd="jobs.stop" {...offProps(!!j.steady, () => setSure(j.id))}
                {...tip({ name: t('core.jobs.stop'), off: j.steady ? t('core.jobs.steadyOff') : undefined })}>{t('core.jobs.stop')}</button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
