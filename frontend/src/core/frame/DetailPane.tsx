// The detail pane (docs/v070/ui/UI_08 1장 — D-1 ~ D-26): four tabs of the frame (대상 · 선택 항목 · 결과 · 옵션 —
// UI_08 ② 라), the head (what it follows), pin (Q2 — the set and the window in use, copied), ✕, a grip on its left
// edge (Q1: 300 · 260 below 1400 · 260 ~ 560). What is in the tabs is given — the frame and the app make it.
import type { ReactNode } from 'react';
import { WidthGrip } from './ExplorerBits';
import { Icon } from './Icon';
import { t } from '../terms';
import { tip } from './tipProps';

export type DetailTab = 'target' | 'picked' | 'result' | 'option';
const TABS: DetailTab[] = ['target', 'picked', 'result', 'option'];

export function DetailPane(p: {
  width: number; setWidth: (w: number) => void;
  tab: DetailTab; setTab: (x: DetailTab) => void;
  /** What it shows now (the set's name and count) — `t-body` when nothing (D-24). */
  head: string; empty: boolean;
  /** The path to it (D-10): each step may pick that node. */
  path: { text: string; run?: () => void }[];
  body: Record<DetailTab, ReactNode>;
  pinned: boolean; pin: () => void; close: () => void;
}) {
  return (
    <aside className="core-detail" aria-label={t('core.detail.name')} data-testid="detail" style={{ width: p.width }}>
      <WidthGrip edge="left" width={p.width} min={260} max={560} set={p.setWidth} name={t('core.detail.width', { min: 260, max: 560 })} />
      <div className="core-detail-head">
        <span className={`${p.empty ? 't-body' : 't-strong'} core-ellipsis core-grow`} data-testid="detail-head" {...tip({ name: p.head, onlyCut: true })}>{p.head}</span>
        <button type="button" className={`core-tbtn${p.pinned ? ' on' : ''}`} aria-pressed={p.pinned} data-cmd="detail.pin"
          aria-label={t('core.detail.pin')} {...tip({ name: t(p.pinned ? 'core.detail.unpin' : 'core.detail.pin'), one: t(p.pinned ? 'core.detail.pinnedOne' : 'core.detail.pinOne') })}
          onClick={p.pin}><Icon name="pin" size={16} /></button>
        <button type="button" className="core-tbtn" aria-label={t('core.detail.close')} {...tip({ name: t('core.detail.close'), key: 'Esc' })} data-cmd="detail.close"
          onClick={p.close}><Icon name="x" size={16} /></button>
      </div>
      {p.path.length > 0 && (
        <nav className="core-detail-path t-label" aria-label={t('core.detail.path')}>
          {p.path.map((x, i) => (
            <span key={i}>{i > 0 && ' › '}{x.run ? <button type="button" className="core-link t-label" onClick={x.run}>{x.text}</button> : x.text}</span>
          ))}
        </nav>
      )}
      <div className="core-detail-tabs" role="tablist" aria-label={t('core.detail.name')}
        onKeyDown={(e) => { // ← → between the tabs (the tab list's own keys)
          const i = TABS.indexOf(p.tab);
          if (e.key === 'ArrowRight') { e.preventDefault(); p.setTab(TABS[(i + 1) % TABS.length]); }
          if (e.key === 'ArrowLeft') { e.preventDefault(); p.setTab(TABS[(i + TABS.length - 1) % TABS.length]); }
        }}>
        {TABS.map((x) => (
          <button key={x} type="button" role="tab" id={`dtab-${x}`} aria-selected={x === p.tab} aria-controls="dpanel" tabIndex={x === p.tab ? 0 : -1}
            className={`core-dtab ${x === p.tab ? 't-strong on' : 't-label'}`} onClick={() => p.setTab(x)} data-tab={x}>{t(`core.detail.${x}`)}</button>
        ))}
      </div>
      <div className="core-detail-body" role="tabpanel" id="dpanel" aria-labelledby={`dtab-${p.tab}`} tabIndex={0} data-testid="detail-body">{p.body[p.tab]}</div>
    </aside>
  );
}

/** A value cut only at its word marks (after `@` · `_` · `-` · a space — review S4-15): the pieces never break inside;
 *  a piece still too wide ends in "…", and the whole value is the tooltip. */
const pieces = (v: string): string[] => v.split(/(?<=[@_\- ])/).filter(Boolean);

/** Rows of names and values (the target tab · a result). */
export function DetailRows({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="core-detail-rows">
      {rows.map(([k, v], i) => [<dt key={`k${i}`} className="t-label">{k}</dt>,
        <dd key={`v${i}`} className="t-value" {...tip({ name: v, onlyCut: true })}>{pieces(v).map((x, j) => <span key={j} className="core-piece">{x}</span>)}</dd>])}
    </dl>
  );
}

/** A said line with a way (an empty tab · a pinned window closed — Q2). */
export function DetailSay({ text, action }: { text: string; action?: { text: string; run: () => void } }) {
  return (
    <div className="core-detail-say t-body">
      <Icon name="s-info" size={16} /><span>{text}</span>
      {action && <button type="button" className="core-link t-body" onClick={action.run}>{action.text}</button>}
    </div>
  );
}
