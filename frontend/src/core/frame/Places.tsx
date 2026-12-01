// rc5 #1 창과 탭 (S9a §3 · 검토 S7-63): the tab row (a tab = one analysis window — its icon · name · ✕; the middle button
// closes it; a wheel or ◂ ▸ scroll a row too long; ▾ lists every window) and the main area (the tab shown, or the
// arrangement's cells). Marks for the checks (S9a §6-3): `[data-area="tabs"] [data-tab-win][data-kind][aria-selected]` ·
// `main.core-main[data-area="main"]`.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { t } from '../terms';
import { Icon } from './Icon';
import { tip } from './tipProps';
import { useOnTop } from './onTop';

export type TabLine = { id: string; kind: string; icon: string; name: string; target?: string; at: 'tab' | 'float' | 'min' | 'out' };

export function TabStrip({ tabs, shown, all, onPick, onClose, onMenu }: { tabs: TabLine[]; shown: string | null; all: TabLine[]; onPick: (id: string) => void; onClose: (id: string) => void;
  /** the tab's own menu (a right click · Shift + F10 on it) */ onMenu?: (id: string, x: number, y: number) => void }) {
  const row = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false); // (the row is wider than its place: ◂ ▸ show)
  const [list, setList] = useState(false);
  useOnTop(list, () => setList(false));
  useLayoutEffect(() => {
    const e = row.current; if (!e) return undefined;
    const fit = () => setOver(e.scrollWidth > e.clientWidth + 1);
    fit(); const o = new ResizeObserver(fit); o.observe(e); return () => o.disconnect();
  }, [tabs.length]);
  useEffect(() => { // (the tab shown is always in sight)
    const e = row.current?.querySelector<HTMLElement>(`[data-tab-win="${shown}"]`); e?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [shown]);
  if (!all.length) return null;
  const by = (d: number) => row.current?.scrollBy({ left: d * 160, behavior: 'smooth' });
  return (
    <div className="core-tabs" data-area="tabs">
      {over && <button type="button" className="core-tbtn" aria-label={t('core.tabs.left')} {...tip({ name: t('core.tabs.left') })} onClick={() => by(-1)} data-cmd="tabs.left"><span aria-hidden="true">◂</span></button>}
      <div ref={row} className="core-tabs-row" role="tablist" aria-label={t('core.tabs')} onWheel={(e) => { if (row.current && e.deltaY) row.current.scrollLeft += e.deltaY; }}>
        {tabs.map((x) => (
          <div key={x.id} role="tab" tabIndex={x.id === shown ? 0 : -1} aria-selected={x.id === shown} className={`core-wtab${x.id === shown ? ' on' : ''}`} data-tab-win={x.id} data-kind={x.kind}
            onClick={() => onPick(x.id)} onAuxClick={(e) => { if (e.button === 1) { e.preventDefault(); onClose(x.id); } }} onMouseDown={(e) => { if (e.button === 1) e.preventDefault(); }}
            onContextMenu={(e) => { if (onMenu) { e.preventDefault(); onMenu(x.id, e.clientX, e.clientY); } }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(x.id); } else if (e.key === 'F10' && e.shiftKey && onMenu) { e.preventDefault(); const b = e.currentTarget.getBoundingClientRect(); onMenu(x.id, b.left + 8, b.bottom); } }}
            {...tip({ name: x.name, one: x.target || undefined })}>
            <Icon name={x.icon} size={16} />
            <span className={`${x.id === shown ? 't-strong' : 't-body'} core-wtab-name`}>{x.name}</span>
            <button type="button" className="core-wtab-x" tabIndex={-1} aria-label={t('core.cmd.close')} data-cmd="win.close" onClick={(e) => { e.stopPropagation(); onClose(x.id); }}><Icon name="x" size={12} /></button>
          </div>
        ))}
      </div>
      {over && <button type="button" className="core-tbtn" aria-label={t('core.tabs.right')} {...tip({ name: t('core.tabs.right') })} onClick={() => by(1)} data-cmd="tabs.right"><span aria-hidden="true">▸</span></button>}
      <span className="core-tabs-list">
        <button type="button" className="core-tbtn" aria-haspopup="menu" aria-expanded={list} aria-label={t('core.tabs.list')} {...tip({ name: t('core.tabs.list') })} onClick={() => setList(!list)} data-cmd="tabs.list"><span aria-hidden="true">▾</span></button>
        {list && (
          <div className="core-menu core-tabs-menu" role="menu" aria-label={t('core.tabs.list')}>
            {all.map((x) => (
              <div key={x.id} role="menuitem" tabIndex={-1} className="core-menu-line t-body" data-win-line={x.id} onClick={() => { setList(false); onPick(x.id); }}
                onKeyDown={(e) => { if (e.key === 'Enter') { setList(false); onPick(x.id); } }}>
                <span className="core-menu-mark" aria-hidden="true">{x.id === shown ? '✓' : ''}</span><Icon name={x.icon} size={16} />
                <span className="core-grow">{x.name}{x.target ? ` — ${x.target}` : ''}</span>
                <span className="t-tick core-tabs-at">{x.at === 'tab' ? '' : t(`core.tabs.at.${x.at}`)}</span>
              </div>
            ))}
          </div>
        )}
      </span>
    </div>
  );
}

/** The arrangement's cells: side = columns · stack = rows · tile = the nearest square (the last row filled from its left). */
export function cellsOf(how: 'tile' | 'side' | 'stack', n: number): { cols: number; rows: number } {
  if (how === 'side') return { cols: n, rows: 1 };
  if (how === 'stack') return { cols: 1, rows: n };
  const cols = Math.ceil(Math.sqrt(n));
  return { cols, rows: Math.ceil(n / cols) };
}

/** The main area: one window (the tab shown) or the arrangement's cells; `over`: the said line · the empty words. */
export function Main({ arr, n, children, over }: { arr: { how: 'tile' | 'side' | 'stack'; cols?: number[]; rows?: number[] } | null; n: number; children: ReactNode; over?: ReactNode }) {
  const c = arr && n ? cellsOf(arr.how, n) : null;
  const share = (xs: number[] | undefined, k: number) => (xs && xs.length === k ? xs.map((x) => `${x}fr`).join(' ') : `repeat(${k}, 1fr)`);
  const style = c ? { gridTemplate: `${share(arr!.rows, c.rows)} / ${share(arr!.cols, c.cols)}` } : undefined;
  return (
    <main className={`core-board core-main${c ? '' : ' core-board-one'}`} data-area="main" data-arr={arr && n ? arr.how : undefined} style={style}>
      {children}{over}
    </main>
  );
}
