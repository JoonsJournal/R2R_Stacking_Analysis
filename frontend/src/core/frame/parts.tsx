// The frame's parts (docs/v070/ui/UI_04 — 3-4): title line · ribbon · explorer · work board · window box · detail pane ·
// status line. Text only through roles (t-*) and terms; colours only through names (var(--…)).
import { useState, type ReactNode } from 'react';
import { t } from '../terms';
import { Icon } from './Icon';

// ── ribbon ──────────────────────────────────────────────────────────────────────────────────────────────────────────
export type Button = { id: string; icon: string; term: string; big?: boolean; on?: boolean; off?: string; run?: () => void };
export type Group = { term: string; buttons: Button[] };
export type Tab = { id: string; term: string; groups: Group[] };

export function TitleLine({ app, right }: { app: string; right?: ReactNode }) {
  return (
    <header className="core-title" data-area="title">
      <span className="t-strong">{app}</span>
      <span className="core-grow" />
      {right}
    </header>
  );
}

export function Ribbon({ tabs, folded = false }: { tabs: Tab[]; folded?: boolean }) {
  const [cur, setCur] = useState(tabs[1]?.id ?? tabs[0]?.id);
  const tab = tabs.find((x) => x.id === cur) ?? tabs[0];
  return (
    <nav className="core-ribbon" data-area="ribbon">
      <div className="core-ribbon-tabs" role="tablist">
        {tabs.map((x) => (
          <button key={x.id} type="button" role="tab" aria-selected={x.id === cur} className={x.id === cur ? 't-strong core-tab on' : 't-body core-tab'}
            onClick={() => setCur(x.id)}>{t(x.term)}</button>
        ))}
      </div>
      {!folded && tab && (
        <div className="core-ribbon-panel" role="tabpanel">
          {tab.groups.map((g) => (
            <section key={g.term} className="core-group">
              <div className="core-group-buttons">
                {g.buttons.map((b) => (
                  <button key={b.id} type="button" className={`core-rbtn${b.big ? ' big' : ''}${b.on ? ' on' : ''}`} disabled={!!b.off}
                    title={b.off ? `${t(b.term)} — ${t(b.off)}` : t(b.term)} onClick={b.run} data-cmd={b.id}>
                    <Icon name={b.icon} size={b.big ? 24 : 20} />
                    <span className={b.off ? 't-body t-off' : 't-body'}>{t(b.term)}</span>
                  </button>
                ))}
              </div>
              <div className="t-tick core-group-name">{t(g.term)}</div>
            </section>
          ))}
        </div>
      )}
    </nav>
  );
}

// ── explorer ────────────────────────────────────────────────────────────────────────────────────────────────────────
export type Row = { key: string; depth: number; label: string; icon?: string; count?: number; open?: boolean; picked?: boolean; cur?: boolean; leaf?: boolean };

export function Explorer({ rows, onRow, onToggle, head }: {
  rows: Row[]; head?: ReactNode;
  onRow: (key: string, mods: { ctrl: boolean; shift: boolean }) => void; onToggle: (key: string) => void;
}) {
  return (
    <aside className="core-explorer">
      <div className="core-explorer-head" data-area="explorer-head">
        <span className="t-strong">{t('core.explorer')}</span>
        <input className="core-input t-body" placeholder={t('core.explorer.filter')} aria-label={t('core.explorer.filter')} />
        {head}
      </div>
      <ul className="core-tree" role="tree">
        {rows.map((r) => (
          <li key={r.key} role="treeitem" aria-selected={!!r.picked} className={`core-row${r.picked ? ' picked' : ''}${r.cur ? ' cur' : ''}`}
            style={{ paddingLeft: 8 + r.depth * 16 }} onClick={(e) => onRow(r.key, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey })}>
            <span className="core-fold" onClick={(e) => { e.stopPropagation(); if (!r.leaf) onToggle(r.key); }}>
              {r.leaf ? null : <Icon name={r.open ? 'cd' : 'cr'} size={16} />}
            </span>
            {r.icon && <Icon name={r.icon} size={16} />}
            <span className={r.picked ? 't-value core-row-label' : 't-body core-row-label'}>{r.label}</span>
            {r.count != null && <span className="t-tick">{r.count}</span>}
          </li>
        ))}
      </ul>
    </aside>
  );
}

// ── work board ──────────────────────────────────────────────────────────────────────────────────────────────────────
export type Layout = 'one' | 'two' | 'four';
export function Board({ layout, children }: { layout: Layout; children: ReactNode[] }) {
  const n = layout === 'one' ? 1 : layout === 'two' ? 2 : 4;
  return <main className={`core-board core-board-${layout}`}>{children.slice(0, n)}</main>;
}

// ── window box ──────────────────────────────────────────────────────────────────────────────────────────────────────
export type WinState = { k: 'ok' } | { k: 'say'; term: string; slots?: Record<string, string | number>; tone?: 'info' | 'warn' };

export function WindowBox(p: {
  icon: string; name: string; active: boolean; summary: string; count: number; sync?: string; line?: string;
  tools: Button[]; state: WinState; changing?: boolean; stale?: boolean; left?: string; onFocus?: () => void; children?: ReactNode;
}) {
  return (
    <section className={`core-win${p.active ? ' active' : ''}`} onMouseDown={p.onFocus} aria-current={p.active || undefined}>
      <div className="core-win-head" data-area="win-head">
        <Icon name={p.icon} size={20} />
        <span className={p.active ? 't-value' : 't-label'}>{p.name}</span>
        <span className="t-body core-ellipsis">{p.summary}</span>
        <span className="t-tick">{t('core.win.count', { n: p.count })}</span>
        {p.sync && <span className="t-mark core-chip" title={t('core.sync.group', { tag: p.sync })}>{p.sync}</span>}
        <span className="core-grow" />
        {p.line && <span className="t-body core-ellipsis core-win-line">{p.line}</span>}
      </div>
      <div className="core-win-tools">
        {p.tools.slice(0, 8).map((b) => (
          <button key={b.id} type="button" className={`core-tbtn${b.on ? ' on' : ''}`} title={t(b.term)} aria-label={t(b.term)} onClick={b.run} data-cmd={b.id}>
            <Icon name={b.icon} size={20} />
          </button>
        ))}
        {p.left && <span className="t-tick core-left">{p.left}</span>}
        {p.stale && <span className="t-mark core-stale">{t('core.win.stale')} <button type="button" className="core-link t-mark">{t('core.win.recalc')}</button></span>}
      </div>
      <div className="core-win-body">
        {p.state.k === 'ok' ? p.children : <div className={`core-say t-body${p.state.tone === 'warn' ? ' warn' : ''}`}>{t(p.state.term, p.state.slots)}</div>}
        {p.changing && <div className="core-veil"><span className="t-mark core-chip">{t('core.win.changing')}</span></div>}
      </div>
    </section>
  );
}

// ── detail pane ─────────────────────────────────────────────────────────────────────────────────────────────────────
export function DetailPane({ line, rows, tab = 'picked' }: { line: string; rows: [string, string][]; tab?: 'target' | 'picked' | 'result' }) {
  const tabs = ['target', 'picked', 'result'] as const;
  return (
    <aside className="core-detail">
      <div className="core-detail-tabs" role="tablist">
        {tabs.map((x) => <span key={x} role="tab" aria-selected={x === tab} className={x === tab ? 't-strong core-dtab on' : 't-label core-dtab'}>{t(`core.detail.${x}`)}</span>)}
      </div>
      <div className="t-head core-detail-line">{line}</div>
      <dl className="core-detail-rows">
        {rows.map(([k, v]) => [<dt key={`k${k}`} className="t-label">{k}</dt>, <dd key={`v${k}`} className="t-value">{v}</dd>])}
      </dl>
    </aside>
  );
}

// ── status line ─────────────────────────────────────────────────────────────────────────────────────────────────────
export function StatusLine({ items, say }: { items: string[]; say?: { text: string; undo?: () => void } }) {
  return (
    <footer className="core-status" data-area="status">
      {say && <span className="t-mark core-say-line">{say.text}{say.undo && <button type="button" className="core-link t-mark" onClick={say.undo}>{t('core.say.undo')}</button>}</span>}
      <span className="core-grow" />
      {items.map((x) => <span key={x} className="t-tick">{x}</span>)}
    </footer>
  );
}
