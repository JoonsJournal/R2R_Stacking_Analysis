// rc5 #1 창과 탭 (S9a §3 · 검토 S7-63): the tab row (a tab = one analysis window — its icon · name · ✕; the middle button
// closes it; a wheel or ◂ ▸ scroll a row too long; ▾ lists every window) and the main area (the tab shown, or the
// arrangement's cells). Marks for the checks (S9a §6-3): `[data-area="tabs"] [data-tab-win][data-kind][aria-selected]` ·
// `main.core-main[data-area="main"]`.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { t } from '../terms';
import { Icon } from './Icon';
import { tip } from './tipProps';
import { useOnTop } from './onTop';

export type TabLine = { id: string; kind: string; icon: string; name: string; target?: string; at: 'tab' | 'float' | 'min' | 'out'; arr?: boolean };

export function TabStrip({ tabs, shown, all, onPick, onClose, onMenu, onMove, onFloatAt, onList, onOutAt, onWinIn, more }: { tabs: TabLine[]; shown: string | null; all: TabLine[]; onPick: (id: string) => void; onClose: (id: string) => void;
  /** G9 §2: lines below the ▾ list (창 배치 — save · the saved ones · manage), a group each */ more?: { id: string; text: string; off?: string; run: () => void }[][];
  /** a line of the ▾ list pressed — that window forward, whatever its place (S7-71 §2 c) */ onList?: (id: string) => void;
  /** the tab's own menu (a right click · Shift + F10 on it) */ onMenu?: (id: string, x: number, y: number) => void;
  /** a tab dragged along the row and let go: before `before` (null: the end) */ onMove?: (id: string, before: string | null) => void;
  /** a tab dragged down into the main area and let go there (client x · y): it floats there */ onFloatAt?: (id: string, x: number, y: number) => void;
  /** 별도 창 걸음 0 §2-1: a tab let go outside the browser window (screen x · y · where in the tab it was held) */ onOutAt?: (id: string, sx: number, sy: number, grabX: number) => void;
  /** §2-2: a separate window's head dropped on the row (its window id) */ onWinIn?: (id: string) => void }) {
  const row = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ id: string; before: string | null; down: boolean; out?: boolean } | null>(null); // (while dragging: drawn here only — one act when let go)
  const dragRef = useRef(drag); dragRef.current = drag;
  useOnTop(!!drag, () => setDrag(null)); // (Esc while dragging: nothing happens — S9a §3-2)
  const startDrag = (e: React.PointerEvent, id: string) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    const x0 = e.clientX, y0 = e.clientY; let on = false;
    const rowBox = row.current?.getBoundingClientRect(), grabX = x0 - (e.currentTarget as HTMLElement).getBoundingClientRect().left;
    if (onOutAt) (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); // (the pointer keeps coming outside the window while held)
    const outside = (ev: PointerEvent) => ev.clientX < -24 || ev.clientY < -24 || ev.clientX > innerWidth + 24 || ev.clientY > innerHeight + 24;
    const move = (ev: PointerEvent) => {
      if (!on && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 5) on = true;
      if (!on) return;
      const down = !!rowBox && ev.clientY > rowBox.bottom + 24;
      const others = [...(row.current?.querySelectorAll<HTMLElement>('[data-tab-win]') ?? [])].filter((x) => x.getAttribute('data-tab-win') !== id);
      const at = others.find((x) => { const b = x.getBoundingClientRect(); return ev.clientX < b.left + b.width / 2; });
      setDrag({ id, before: at?.getAttribute('data-tab-win') ?? null, down, out: !!onOutAt && outside(ev) });
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      const d = dragRef.current; setDrag(null);
      if (!on || !d) return;
      if (onOutAt && outside(ev)) onOutAt(id, ev.screenX, ev.screenY, grabX); // (Esc before it: the drag is let go — nothing)
      else if (d.down) onFloatAt?.(id, ev.clientX, ev.clientY); else onMove?.(id, d.before);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  const [over, setOver] = useState(false); // (the row is wider than its place: ◂ ▸ show)
  const [list, setList] = useState(false);
  const aim = useRef<number | null>(null);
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
  // (◂ ▸ step from where the row is going, not where it is — quick presses add up while it glides)
  const by = (d: number) => {
    const e = row.current; if (!e) return;
    const from = aim.current ?? e.scrollLeft, to = Math.max(0, Math.min(e.scrollWidth - e.clientWidth, from + d * 160));
    aim.current = to; e.scrollTo({ left: to, behavior: 'smooth' });
    window.setTimeout(() => { if (aim.current === to) aim.current = null; }, 600);
  };
  const reveal = (id: string) => row.current?.querySelector<HTMLElement>(`[data-tab-win="${id}"]`)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  return (
    <div className="core-tabs" data-area="tabs">
      {over && <button type="button" className="core-tbtn" aria-label={t('core.tabs.left')} {...tip({ name: t('core.tabs.left') })} onClick={() => by(-1)} data-cmd="tabs.left"><span aria-hidden="true">◂</span></button>}
      <div ref={row} className="core-tabs-row" role="tablist" aria-label={t('core.tabs')} data-win-in={onWinIn ? 1 : undefined}
        onDragOver={onWinIn ? (e) => { if (e.dataTransfer.types.includes('application/x-anda-win')) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } } : undefined}
        onDrop={onWinIn ? (e) => { const id = e.dataTransfer.getData('application/x-anda-win'); if (id) { e.preventDefault(); onWinIn(id); } } : undefined} onWheel={(e) => { if (row.current && e.deltaY) row.current.scrollLeft += e.deltaY; }}>
        {tabs.map((x) => (
          <div key={x.id} role="tab" tabIndex={x.id === shown ? 0 : -1} aria-selected={x.id === shown} className={`core-wtab${x.id === shown ? ' on' : ''}${drag?.id === x.id ? ' core-wtab-drag' : ''}${drag && !drag.down && drag.before === x.id ? ' core-wtab-before' : ''}`} data-tab-win={x.id} data-kind={x.kind}
            onPointerDown={(e) => startDrag(e, x.id)} onClick={() => onPick(x.id)} onAuxClick={(e) => { if (e.button === 1) { e.preventDefault(); onClose(x.id); } }} onMouseDown={(e) => { if (e.button === 1) e.preventDefault(); }}
            onContextMenu={(e) => { if (onMenu) { e.preventDefault(); onMenu(x.id, e.clientX, e.clientY); } }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(x.id); } else if (e.key === 'F10' && e.shiftKey && onMenu) { e.preventDefault(); const b = e.currentTarget.getBoundingClientRect(); onMenu(x.id, b.left + 8, b.bottom); } }}
            {...tip({ name: x.name, one: x.target || undefined })}>
            <Icon name={x.icon} size={16} />
            <span className={`${x.id === shown ? 't-strong' : 't-body'} core-wtab-name`}>{x.name}</span>
            {drag?.id === x.id && drag.out && <span className="t-mark core-chip" data-testid="tab-out-chip">{t('core.win.outDrop')}</span>}
            <button type="button" className="core-wtab-x" tabIndex={-1} aria-label={t('core.cmd.close')} data-cmd="win.close" onClick={(e) => { e.stopPropagation(); onClose(x.id); }}><Icon name="x" size={12} /></button>
          </div>
        ))}
        {drag && !drag.down && drag.before === null && <span className="core-wtab-end" aria-hidden="true" />}
      </div>
      {over && <button type="button" className="core-tbtn" aria-label={t('core.tabs.right')} {...tip({ name: t('core.tabs.right') })} onClick={() => by(1)} data-cmd="tabs.right"><span aria-hidden="true">▸</span></button>}
      <span className="core-tabs-list">
        <button type="button" className="core-tbtn" aria-haspopup="menu" aria-expanded={list} aria-label={t('core.tabs.list')} {...tip({ name: t('core.tabs.list') })} onClick={() => setList(!list)} data-cmd="tabs.list"><span aria-hidden="true">▾</span></button>
        {list && (
          <div className="core-menu core-tabs-menu" role="menu" aria-label={t('core.tabs.list')}>
            {all.map((x) => (
              <div key={x.id} role="menuitem" tabIndex={-1} className="core-menu-line t-body" data-win-line={x.id} onClick={() => { setList(false); (onList ?? onPick)(x.id); reveal(x.id); }}
                onKeyDown={(e) => { if (e.key === 'Enter') { setList(false); (onList ?? onPick)(x.id); reveal(x.id); } }}>
                <span className="core-menu-mark" aria-hidden="true">{x.id === shown ? '✓' : ''}</span><Icon name={x.icon} size={16} />
                <span className="core-grow">{x.name}{x.target ? ` — ${x.target}` : ''}</span>
                <span className="t-tick core-tabs-at" data-at={x.at === 'float' && x.arr ? 'arr' : x.at}>{t(`core.tabs.at.${x.at === 'float' && x.arr ? 'arr' : x.at}`)}</span>
              </div>
            ))}
            {(more ?? []).filter((g) => g.length).map((g, gi) => (
              <div key={gi} role="group" className="core-tabs-more">
                {g.map((x) => (
                  <div key={x.id} role="menuitem" tabIndex={-1} aria-disabled={x.off ? true : undefined} className={`core-menu-line t-body${x.off ? ' off' : ''}`} data-cmd={x.id} {...tip({ name: x.text, off: x.off })}
                    onClick={() => { if (x.off) return; setList(false); x.run(); }} onKeyDown={(e) => { if (e.key === 'Enter' && !x.off) { setList(false); x.run(); } }}>
                    <span className="core-menu-mark" aria-hidden="true" /><span className="core-grow">{x.text}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </span>
    </div>
  );
}

/** The arrangement's cells: side = columns · stack = rows · tile = the nearest square (the last row filled from its left). */
export function cellsOf(how: 'tile' | 'side' | 'stack', n: number, across?: number): { cols: number; rows: number } {
  if (how === 'side') return { cols: n, rows: 1 };
  if (how === 'stack') return { cols: 1, rows: n };
  const cols = across && across > 0 ? Math.min(across, n) : Math.ceil(Math.sqrt(n));
  return { cols, rows: Math.ceil(n / cols) };
}

/** The main area: one window (the tab shown) or the arrangement's cells, and the floating windows over it; `over`: the said
 *  line · the empty words. The cuts between the cells drag (one act when let go · a double click: even). */
export function Main({ arr, n, children, floats, over, onCuts, mainRef, onWinIn }: { arr: { how: 'tile' | 'side' | 'stack'; cols?: number[]; rows?: number[]; across?: number } | null; n: number; children: ReactNode; floats?: ReactNode; over?: ReactNode;
  onCuts?: (c: { cols?: number[]; rows?: number[] }) => void; mainRef?: React.RefObject<HTMLElement>; /** 별도 창 §2-2: a separate window's head dropped on the main area */ onWinIn?: (id: string) => void }) {
  const c = arr && n ? cellsOf(arr.how, n, arr.across) : null;
  const [drag, setDrag] = useState<{ cols?: number[]; rows?: number[] } | null>(null);
  const own = useRef<HTMLElement>(null);
  const el = mainRef ?? own;
  const even = (k: number) => Array.from({ length: k }, () => 1 / k);
  const sh = (xs: number[] | undefined, k: number) => (xs && xs.length === k ? xs : even(k));
  const cols = c ? sh(drag?.cols ?? arr!.cols, c.cols) : [], rows = c ? sh(drag?.rows ?? arr!.rows, c.rows) : [];
  const style = c ? { gridTemplate: `${rows.map((x) => `${x}fr`).join(' ')} / ${cols.map((x) => `${x}fr`).join(' ')}` } : undefined;
  const cut = (axis: 'x' | 'y', i: number) => {
    const xs = axis === 'x' ? cols : rows, at = xs.slice(0, i + 1).reduce((a, b) => a + b, 0) / xs.reduce((a, b) => a + b, 0);
    return (
      <div key={`${axis}${i}`} className={`core-board-split core-board-split-${axis}`} data-testid={`arr-cut-${axis}`} role="separator" aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'} aria-label={t('core.arr.cut')}
        style={axis === 'x' ? { left: `${at * 100}%` } : { top: `${at * 100}%` }}
        onPointerDown={(e) => {
          const box = el.current?.getBoundingClientRect(); if (!box) return;
          e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
          const start = xs.map((x) => x / xs.reduce((a, b) => a + b, 0));
          const size = axis === 'x' ? box.width : box.height, lo = 120 / size; // (a cell is never under 120 px)
          const at2 = (ev: PointerEvent) => {
            const pos = ((axis === 'x' ? ev.clientX - box.left : ev.clientY - box.top) / size);
            const before = start.slice(0, i).reduce((a, b) => a + b, 0), pair = start[i] + start[i + 1];
            const a = Math.min(pair - lo, Math.max(lo, pos - before));
            const next = [...start]; next[i] = a; next[i + 1] = pair - a;
            return next.map((x) => Math.round(x * 1000) / 1000);
          };
          const move = (ev: PointerEvent) => setDrag(axis === 'x' ? { cols: at2(ev), rows } : { cols, rows: at2(ev) });
          const up = (ev: PointerEvent) => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); setDrag(null); onCuts?.(axis === 'x' ? { cols: at2(ev), rows: arr?.rows } : { cols: arr?.cols, rows: at2(ev) }); };
          window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
        }}
        onDoubleClick={() => onCuts?.(axis === 'x' ? { rows: arr?.rows } : { cols: arr?.cols })} {...tip({ name: t('core.arr.cut'), one: t('core.arr.cutTip') })} />
    );
  };
  return (
    <main ref={el} className={`core-board core-main${c ? '' : ' core-board-one'}${drag ? ' core-board-dragging' : ''}`} data-area="main" data-arr={arr && n ? arr.how : undefined} style={style} data-win-in={onWinIn ? 1 : undefined}
      onDragOver={onWinIn ? (e) => { if (e.dataTransfer.types.includes('application/x-anda-win')) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } } : undefined}
      onDrop={onWinIn ? (e) => { const id = e.dataTransfer.getData('application/x-anda-win'); if (id) { e.preventDefault(); onWinIn(id); } } : undefined}>
      {children}
      {c && onCuts && cols.slice(0, -1).map((_, i) => cut('x', i))}
      {c && onCuts && rows.slice(0, -1).map((_, i) => cut('y', i))}
      {floats}{over}
    </main>
  );
}

export type Rect = { x: number; y: number; w: number; h: number };
/** A floating window's box over the main area: moved by its head · sized by its edges and corners (one act when let go);
 *  kept inside the main area when drawn (its rect is not written back). */
export function FloatBox({ id, rect, z, min, main, onRect, onRaise, children }: { id: string; rect: Rect; z: number; min?: { w: number; h: number }; main: React.RefObject<HTMLElement>;
  onRect: (r: Rect) => void; onRaise: () => void; children: (headDown: (e: React.PointerEvent) => void) => ReactNode }) {
  const [live, setLive] = useState<Rect | null>(null);
  const liveRef = useRef(live); liveRef.current = live;
  const [box, setBox] = useState<{ w: number; h: number }>({ w: 1200, h: 700 });
  useLayoutEffect(() => {
    const m = main.current; if (!m) return undefined;
    const fit = () => setBox({ w: m.clientWidth, h: m.clientHeight });
    fit(); const o = new ResizeObserver(fit); o.observe(m); return () => o.disconnect();
  }, [main]);
  const minW = Math.max(280, min?.w ?? 0), minH = Math.max(180, (min?.h ?? 0) + 96);
  const keep = (r: Rect): Rect => {
    const w = Math.min(Math.max(minW, r.w), Math.max(minW, box.w)), h = Math.min(Math.max(minH, r.h), Math.max(minH, box.h));
    return { x: Math.round(Math.min(Math.max(0, r.x), Math.max(0, box.w - 80))), y: Math.round(Math.min(Math.max(0, r.y), Math.max(0, box.h - 32))), w: Math.round(w), h: Math.round(h) };
  };
  const r = keep(live ?? rect);
  const drag = (e: React.PointerEvent, how: string) => {
    e.preventDefault(); e.stopPropagation(); onRaise();
    const x0 = e.clientX, y0 = e.clientY, s = r;
    const at = (ev: PointerEvent): Rect => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (how === 'move') return { ...s, x: s.x + dx, y: s.y + dy };
      let { x, y, w, h } = s;
      if (how.includes('e')) w = s.w + dx;
      if (how.includes('s')) h = s.h + dy;
      if (how.includes('w')) { w = s.w - dx; x = s.x + Math.min(dx, s.w - minW); }
      if (how.includes('n')) { h = s.h - dy; y = s.y + Math.min(dy, s.h - minH); }
      return { x, y, w, h };
    };
    let moved = false;
    // (S9a §3-1 · §8-6 반쪽 맞춤: the head let go at the main area's left · right edge — that half)
    const half = (ev: PointerEvent): Rect | null => {
      if (how !== 'move') return null;
      const m = main.current?.getBoundingClientRect(); if (!m) return null;
      if (ev.clientX <= m.left + 12) return { x: 0, y: 0, w: Math.round(box.w / 2), h: box.h };
      if (ev.clientX >= m.right - 12) return { x: Math.round(box.w / 2), y: 0, w: box.w - Math.round(box.w / 2), h: box.h };
      return null;
    };
    const move = (ev: PointerEvent) => { if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 3) return; moved = true; setLive(half(ev) ?? at(ev)); };
    const up = (ev: PointerEvent) => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); setLive(null); if (moved) onRect(keep(half(ev) ?? at(ev))); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  return (
    <div className={`core-float${live ? ' core-float-moving' : ''}`} data-float-win={id} style={{ left: r.x, top: r.y, width: r.w, height: r.h, zIndex: 10 + z }} onPointerDownCapture={() => onRaise()}>
      {children((e) => drag(e, 'move'))}
      {['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map((k) => <div key={k} className={`core-float-edge core-float-${k}`} onPointerDown={(e) => drag(e, k)} aria-hidden="true" />)}
    </div>
  );
}

/** The minimized row (only when one is there): a name each — pressed: back · ✕ · its menu. */
export function MinStrip({ mins, onRestore, onClose, onMenu }: { mins: TabLine[]; onRestore: (id: string) => void; onClose: (id: string) => void; onMenu?: (id: string, x: number, y: number) => void }) {
  if (!mins.length) return null;
  return (
    <div className="core-mins" data-area="mins" role="toolbar" aria-label={t('core.mins')}>
      {mins.map((x) => (
        <span key={x.id} className="core-min" data-min-win={x.id} data-kind={x.kind} onContextMenu={(e) => { if (onMenu) { e.preventDefault(); onMenu(x.id, e.clientX, e.clientY); } }}>
          <button type="button" className="core-min-name t-body" onClick={() => onRestore(x.id)} {...tip({ name: t('core.cmd.winRestore'), one: x.name })} data-cmd="win.restore"><Icon name={x.icon} size={16} /><span>{x.name}</span></button>
          <button type="button" className="core-wtab-x" aria-label={t('core.cmd.close')} onClick={() => onClose(x.id)} data-cmd="win.close"><Icon name="x" size={12} /></button>
        </span>
      ))}
    </div>
  );
}
