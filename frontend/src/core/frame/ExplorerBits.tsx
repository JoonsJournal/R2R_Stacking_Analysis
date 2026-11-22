// The explorer's frame around the tree (docs/v070/ui/UI_07 12장 — stage 4 step 2 ②-b): the head's four buttons, the
// filter panel and its chips, the summary with [✕ 선택 해제], and the grip that drags the width. Words come as text
// (already the reader's language); kinds of filters are the app's (UI_07 E-27 · E-28 · E-30 — its registration).
import { useRef } from 'react';
import { t } from '../terms';
import { Icon } from './Icon';
import { tip } from './tipProps';

export type FilterGroup = { id: string; name: string; options: { id: string; text: string }[]; value: string; set: (v: string) => void };
export type Chip = { id: string; text: string; clear: () => void };

/** The head's buttons (UI_07 E-37 ~ E-39 · E-32). `filtered`: something is hidden by a filter. */
export function ExplorerTools(p: { filtered: boolean; panel: boolean; togglePanel: () => void; sortOn: boolean; sortText: string; toggleSort: () => void; collapse: () => void; close: () => void }) {
  const b = (id: string, icon: string, name: string, run: () => void, on?: boolean, more?: string, lit = on) => (
    <button key={id} type="button" className={`core-tbtn${lit ? ' on' : ''}`} aria-label={name} aria-pressed={on === undefined ? undefined : on}
      {...tip({ name, one: more })} onClick={run} data-cmd={`explorer.${id}`}><Icon name={icon} size={16} /></button>
  );
  return (
    <span className="core-explorer-tools">
      {/* pressed = something filtered (E-32); lit also while the panel is open */}
      {b('filter', 'filter', t('core.explorer.filterBtn'), p.togglePanel, p.filtered, p.filtered ? t('core.explorer.filtered') : undefined, p.filtered || p.panel)}
      {b('sort', 'sort', p.sortText, p.toggleSort, p.sortOn)}
      {b('collapse', 'cu', t('core.explorer.collapse'), p.collapse)}
      {b('close', 'x', t('core.explorer.close'), p.close, undefined, t('core.explorer.closeOne'))}
    </span>
  );
}

/** The filter panel (UI_07 E-33): a group of choices for each kind of filter, and [닫기]. */
export function FilterPanel({ groups, close }: { groups: FilterGroup[]; close: () => void }) {
  return (
    <div className="core-filter-panel" role="dialog" aria-label={t('core.explorer.filterBtn')} data-testid="explorer-panel"
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}>
      {groups.map((g) => (
        <div key={g.id} className="core-filter-group" role="group" aria-label={g.name}>
          <span className="t-label">{g.name}</span>
          <span className="core-seg">
            {[{ id: '', text: t('core.explorer.all') }, ...g.options].map((o) => (
              <button key={o.id || 'all'} type="button" className={`core-seg-btn t-body${g.value === o.id ? ' on' : ''}`} aria-pressed={g.value === o.id}
                onClick={() => g.set(o.id)} data-filter={`${g.id}:${o.id}`}>{o.text}</button>
            ))}
          </span>
        </div>
      ))}
      <button type="button" className="core-link t-body" onClick={close}>{t('core.explorer.panelClose')}</button>
    </div>
  );
}

/** What is on, as chips with ✕ (UI_07 E-31 · E-87). */
export function Chips({ chips }: { chips: Chip[] }) {
  if (!chips.length) return null;
  return (
    <div className="core-chips" data-testid="explorer-chips">
      {chips.map((c) => (
        <span key={c.id} className="core-chip t-body">{c.text}
          <button type="button" className="core-chip-x" aria-label={t('core.explorer.chipClear', { what: c.text })} {...tip({ name: t('core.explorer.chipClear', { what: c.text }) })} onClick={c.clear}><Icon name="x" size={16} /></button>
        </span>
      ))}
    </div>
  );
}

/** Under the tree: what is chosen, and [✕ 선택 해제] (UI_07 E-78 · E-79). */
export function ExplorerFoot({ left, right, clear }: { left: string; right?: string; clear?: () => void }) {
  return (
    <div className="core-explorer-foot" data-testid="explorer-foot">
      <span className="t-body core-ellipsis">{left}</span>
      {right && <span className="t-label core-ellipsis">{right}</span>}
      <button type="button" className="core-tbtn" aria-label={t('core.cmd.unpick')} {...tip({ name: t('core.cmd.unpick'), key: 'Esc', off: clear ? undefined : t('core.explorer.nothing') })}
        aria-disabled={clear ? undefined : true} onClick={() => clear?.()} data-cmd="explorer.unpick"><Icon name="x" size={16} /></button>
    </div>
  );
}

/** The right edge's grip: drag to change the width (UI_07 E-80 — `min` ~ `max` (Q7: 220 ~ 420), kept by the frame). */
export function WidthGrip({ width, min, max, set }: { width: number; min: number; max: number; set: (w: number) => void }) {
  const start = useRef<{ x: number; w: number } | null>(null);
  return (
    <div className="core-grip" role="separator" aria-orientation="vertical" aria-valuemin={min} aria-valuemax={max} aria-valuenow={width} tabIndex={0}
      {...tip({ name: t('core.explorer.width', { min, max }) })} data-testid="explorer-grip"
      onPointerDown={(e) => { start.current = { x: e.clientX, w: width }; (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { if (start.current) set(Math.max(min, Math.min(max, start.current.w + e.clientX - start.current.x))); }}
      onPointerUp={() => { start.current = null; }}
      onKeyDown={(e) => { if (e.key === 'ArrowLeft') set(Math.max(min, width - 10)); if (e.key === 'ArrowRight') set(Math.min(max, width + 10)); }} />
  );
}
