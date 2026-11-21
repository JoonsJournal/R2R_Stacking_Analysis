// RC6 3 오른쪽 클릭 메뉴 — one menu for every chart: a head line, groups of items in the fixed order (open → range → play
// → analyse → export → let go; a thin line between groups), each item's shortcut faint on the right (as in a spreadsheet),
// an item that cannot be used greyed with its reason on hover; at the mouse (folded inwards at the screen's edges); closed
// by an item, a click outside, Esc, a scroll or a window resize; ↑ ↓ and Enter.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { countUse } from '../lib/interaction';
import { closeMenu, type MenuGroup, useMenu } from '../lib/contextMenu';

/** Mounted once (App): the open menu. */
export function ContextMenuHost() {
  const menu = useMenu((s) => s.menu);
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [cur, setCur] = useState(-1);
  useLayoutEffect(() => {  // folded inwards at the window's edges
    if (!menu || !box.current) { setPos(null); return; }
    const r = box.current.getBoundingClientRect();
    const W = document.documentElement.clientWidth, H = document.documentElement.clientHeight; // (without the scroll bars)
    setPos({ x: Math.max(4, Math.min(menu.x, W - r.width - 4)), y: Math.max(4, Math.min(menu.y, H - r.height - 4)) });
    setCur(-1);
  }, [menu]);
  useEffect(() => {
    if (!menu) return;
    const usable = menu.items.map((it, i) => (it.off ? -1 : i)).filter((i) => i >= 0);
    const down = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) closeMenu(); };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeMenu(); return; } // (the menu first: the selection stays)
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); e.stopImmediatePropagation();
        const k = usable.indexOf(cur);
        setCur(usable[(k + (e.key === 'ArrowDown' ? 1 : -1) + usable.length) % usable.length] ?? -1);
        return;
      }
      if (e.key === 'Enter' && cur >= 0) { e.preventDefault(); e.stopImmediatePropagation(); const it = menu.items[cur]; closeMenu(); countUse(`${menu.name}.menu.${it.key}`); it.run(); }
    };
    // a scroll or a resize the person made (the page moved · the window changed size) — not a chart's own layout settling
    const y0 = window.scrollY, w0 = window.innerWidth, h0 = window.innerHeight;
    const sc = document.querySelector('.ns-scroll'), s0 = sc?.scrollTop ?? 0; // (v0.7.0 new frame: the screen scrolls in this box, not the page)
    const away = () => { if (Math.abs(window.scrollY - y0) > 4 || Math.abs((sc?.scrollTop ?? 0) - s0) > 4 || window.innerWidth !== w0 || window.innerHeight !== h0) closeMenu(); };
    const wheel = () => closeMenu();
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', key, true);
    window.addEventListener('scroll', away);
    sc?.addEventListener('scroll', away);
    window.addEventListener('wheel', wheel, { passive: true });
    window.addEventListener('resize', away);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('scroll', away);
      sc?.removeEventListener('scroll', away);
      window.removeEventListener('wheel', wheel);
      window.removeEventListener('resize', away);
    };
  }, [menu, cur]);
  if (!menu) return null;
  let lastGroup: MenuGroup | null = null;
  return (
    <div ref={box} className="panel ctx-menu small" role="menu" aria-label={menu.head} data-testid="ctx-menu" data-kind={menu.kind}
      style={{ position: 'fixed', left: pos?.x ?? menu.x, top: pos?.y ?? menu.y, visibility: pos ? 'visible' : 'hidden', zIndex: 1000 }}
      onContextMenu={(e) => e.preventDefault()}>
      <div className="ctx-head" data-testid="ctx-head">{menu.head}</div>
      {menu.items.map((it, i) => {
        const line = lastGroup != null && it.group !== lastGroup;
        lastGroup = it.group;
        return (
          <div key={it.key}>
            {line && <div className="ctx-line" role="separator" />}
            <button type="button" role="menuitem" className={`ctx-item${i === cur ? ' cur' : ''}`} data-testid={it.testid ?? `ctx-${it.key}`} data-group={it.group}
              disabled={!!it.off} title={it.off || undefined} onMouseEnter={() => setCur(it.off ? -1 : i)}
              onClick={() => { closeMenu(); countUse(`${menu.name}.menu.${it.key}`); it.run(); }}>
              <span>{it.label}</span>{it.shortcut && <span className="ctx-key">{it.shortcut}</span>}
            </button>
          </div>
        );
      })}
    </div>
  );
}
