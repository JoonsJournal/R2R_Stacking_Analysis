// The quick menu (ARCH_05 6.4 — UI_07 E-60 ~ E-72): a head, groups in the frame's order, a line per command with its
// key or hint; an off line stays, dimmed, with its reason (U-81). ↑ ↓ Home End move, Enter · Space run; Esc (the
// frame's) and a press outside close it. Words come as text (the frame made them from the command list).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { tip } from './tipProps';
import { useOnTop } from './onTop';

export type MenuLine = { id: string; text: string; hint?: string; off?: string; on?: boolean; run: () => void };

export function QuickMenu({ x, y, head, groups, close }: { x: number; y: number; head: string; groups: MenuLine[][]; close: () => void }) {
  const box = useRef<HTMLDivElement | null>(null);
  const [at, setAt] = useState({ x, y });
  useOnTop(true, close);
  useLayoutEffect(() => { // inside the window
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    setAt({ x: Math.max(4, Math.min(x, window.innerWidth - r.width - 4)), y: Math.max(4, Math.min(y, window.innerHeight - r.height - 4)) });
    (box.current?.querySelector('[role=menuitem]:not([aria-disabled=true])') as HTMLElement | null)?.focus();
  }, [x, y]);
  useEffect(() => {
    const away = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) close(); };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [close]);
  const move = (d: 1 | -1 | 'first' | 'last') => {
    const items = [...(box.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    const j = d === 'first' ? 0 : d === 'last' ? items.length - 1 : (i + d + items.length) % items.length;
    items[j]?.focus();
  };
  const shown = groups.filter((g) => g.length);
  return (
    <div ref={box} className="core-menu" role="menu" aria-label={head} style={{ left: at.x, top: at.y }} data-testid="quick-menu"
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); move(1); } else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
        else if (e.key === 'Home') { e.preventDefault(); move('first'); } else if (e.key === 'End') { e.preventDefault(); move('last'); }
      }}>
      <div className="core-menu-head t-label core-ellipsis">{head}</div>
      {shown.map((g, gi) => (
        <div key={gi} role="group" className="core-menu-group">
          {g.map((l) => (
            <div key={l.id} role="menuitem" tabIndex={-1} aria-disabled={l.off ? true : undefined} data-cmd={l.id}
              className={`core-menu-line t-body${l.off ? ' off' : ''}`} {...(l.off ? tip({ name: l.text, off: l.off }) : {})}
              onClick={() => { if (l.off) return; close(); l.run(); }}
              onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !l.off) { e.preventDefault(); close(); l.run(); } }}>
              <span className="core-grow">{l.text}</span>
              {l.hint && <span className="t-tick core-menu-hint">{l.hint}</span>}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
