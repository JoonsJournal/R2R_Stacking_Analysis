// The quick menu (ARCH_05 6.4 — UI_07 E-60 ~ E-72): a head, groups in the frame's order, a line per command with its
// key or hint; an off line stays, dimmed, with its reason (U-81). ↑ ↓ Home End move, Enter · Space run; Esc (the
// frame's) and a press outside close it. Words come as text (the frame made them from the command list).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { tip } from './tipProps';
import { useOnTop } from './onTop';
import { Icon } from './Icon';

/** U-142 ① (review S6-13a): a line's icon — the ribbon's own (the same part · the same picture) · none: the slot kept (the words line up). */
const LineIcon = ({ name }: { name?: string }) => <span className="core-menu-icon" data-icon={name ?? ''} aria-hidden="true">{name ? <Icon name={name} size={16} /> : null}</span>;

export type MenuLine = { id: string; text: string; hint?: string; off?: string; on?: boolean; run: () => void; icon?: string;
  /** The values of one thing under its name (review S4-52): this line opens them beside it (→ · the pointer). */
  sub?: MenuLine[] };

export function QuickMenu({ x, y, head, groups, close }: { x: number; y: number; head: string; groups: MenuLine[][]; close: () => void }) {
  const box = useRef<HTMLDivElement | null>(null);
  const [at, setAt] = useState({ x, y });
  const [openAt, setOpenAt] = useState<{ id: string; x: number; y: number } | null>(null); // (the line whose values are shown beside it — S4-52)
  const open = openAt?.id ?? null;
  // (걸음 2-5 ②: a folded line — 이 창의 표시 — may hold a thing's values in turn: one more level, beside it)
  const [open2, setOpen2] = useState<{ id: string; x: number; y: number } | null>(null);
  // (5단계 차례 1: the lines scroll when the menu is taller than the screen — U-100's 1366 × 768 — so a values list is
  //  placed on the screen beside its line, not inside the scrolled box that would cut it)
  const setOpen = (id: string | null) => { setOpen2(null); const r = id ? box.current?.querySelector(`[data-cmd="${id}"]`)?.getBoundingClientRect() : null; setOpenAt(id && r ? { id, x: r.right, y: r.top - 4 } : null); };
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
    const items = [...(box.current?.querySelectorAll<HTMLElement>(':scope > .core-menu-scroll > .core-menu-group > [role=menuitem]') ?? [])]; // (the menu's own lines — a values list moves by its own keys)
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
      <div className="core-menu-scroll">
      {shown.map((g, gi) => (
        <div key={gi} role="group" className="core-menu-group">
          {g.map((l) => (l.sub ? (
            // review S4-52: one thing's values beside its name — the pointer or → opens them, ← · Esc go back
            <div key={l.id} role="menuitem" tabIndex={-1} aria-haspopup="menu" aria-expanded={open === l.id} data-cmd={l.id}
              className={`core-menu-line core-menu-parent t-body${open === l.id ? ' open' : ''}`}
              onMouseEnter={() => setOpen(l.id)} onClick={() => setOpen(open === l.id ? null : l.id)}
              onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); setOpen(l.id); requestAnimationFrame(() => (box.current?.querySelector(`[data-sub="${l.id}"] [role^=menuitem]:not([aria-disabled=true])`) as HTMLElement | null)?.focus()); } }}>
              <LineIcon name={l.icon} /><span className="core-grow">{l.text}</span><span className="t-tick core-menu-hint" aria-hidden="true">▸</span>
              {open === l.id && (
                <div className="core-menu core-submenu" role="menu" aria-label={l.text} data-sub={l.id} style={openAt ? { left: openAt.x, top: Math.max(4, Math.min(openAt.y, window.innerHeight - 4 - 30 * l.sub.length)) } : undefined}
                  onKeyDown={(e) => { if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); setOpen(null); (box.current?.querySelector(`[data-cmd="${l.id}"]`) as HTMLElement | null)?.focus(); } }}>
                  {l.sub.map((v) => (v.sub ? (
                    <div key={v.id} role="menuitem" tabIndex={-1} aria-haspopup="menu" aria-expanded={open2?.id === v.id} data-cmd={v.id}
                      className={`core-menu-line core-menu-parent t-body${open2?.id === v.id ? ' open' : ''}`}
                      onMouseEnter={(e) => { const r = e.currentTarget.getBoundingClientRect(); setOpen2({ id: v.id, x: r.right, y: r.top - 4 }); }}
                      onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); setOpen2(open2?.id === v.id ? null : { id: v.id, x: r.right, y: r.top - 4 }); }}>
                      <LineIcon name={v.icon} /><span className="core-grow">{v.text}</span><span className="t-tick core-menu-hint" aria-hidden="true">▸</span>
                      {open2?.id === v.id && (
                        <div className="core-menu core-submenu" role="menu" aria-label={v.text} data-sub={v.id} style={{ left: open2.x, top: Math.max(4, Math.min(open2.y, window.innerHeight - 4 - 30 * v.sub.length)) }}>
                          {v.sub.map((w) => (
                            <div key={w.id} role="menuitemradio" aria-checked={!!w.on} tabIndex={-1} aria-disabled={w.off ? true : undefined} data-cmd={w.id}
                              className={`core-menu-line t-body${w.off ? ' off' : ''}`} {...(w.off ? tip({ name: w.text, off: w.off }) : {})}
                              onClick={(e) => { e.stopPropagation(); if (w.off) return; close(); w.run(); }}>
                              <span className="core-menu-mark" aria-hidden="true">{w.on ? '✓' : ''}</span><LineIcon name={w.icon} /><span className="core-grow">{w.text}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div key={v.id} role="menuitemradio" aria-checked={!!v.on} tabIndex={-1} aria-disabled={v.off ? true : undefined} data-cmd={v.id}
                      className={`core-menu-line t-body${v.off ? ' off' : ''}`} {...(v.off ? tip({ name: v.text, off: v.off }) : {})}
                      onClick={(e) => { e.stopPropagation(); if (v.off) return; close(); v.run(); }}
                      onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !v.off) { e.preventDefault(); e.stopPropagation(); close(); v.run(); } }}>
                      <span className="core-menu-mark" aria-hidden="true">{v.on ? '✓' : ''}</span><LineIcon name={v.icon} /><span className="core-grow">{v.text}</span>
                      {v.hint && <span className="t-tick core-menu-hint">{v.hint}</span>}{/* (검토 S7-104 §2: 상세 ▸ › 상세 보기 keeps '두 번 클릭') */}
                    </div>
                  )))}
                </div>
              )}
            </div>
          ) : (
            <div key={l.id} role="menuitem" tabIndex={-1} aria-disabled={l.off ? true : undefined} data-cmd={l.id}
              className={`core-menu-line t-body${l.off ? ' off' : ''}`} {...(l.off ? tip({ name: l.text, off: l.off }) : {})}
              onMouseEnter={() => setOpen(null)}
              onClick={() => { if (l.off) return; close(); l.run(); }}
              onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !l.off) { e.preventDefault(); close(); l.run(); } }}>
              <LineIcon name={l.icon} /><span className="core-grow">{l.text}</span>
              {l.hint && <span className="t-tick core-menu-hint">{l.hint}</span>}
            </div>
          )))}
        </div>
      ))}
      </div>
    </div>
  );
}
