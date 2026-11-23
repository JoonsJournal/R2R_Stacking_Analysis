// What covers the board (UI_08 4장 H-1 ~ H-10 · 2장 R-17 · R-27): the start panel (the app's cards · the last layouts'
// place) and a plain dialog (바뀐 것 · 정보). A `dialog` with its name and a named ✕; Esc (the frame's — on top first),
// ✕ and choosing close it.
import type { ReactNode } from 'react';
import { Icon } from './Icon';
import { useOnTop } from './onTop';
import { tip } from './tipProps';
import { t } from '../terms';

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
