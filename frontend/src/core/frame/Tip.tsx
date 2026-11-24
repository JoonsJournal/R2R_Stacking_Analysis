// The frame's one tooltip (docs/v070/ui/UI_06 8장 · UI_04 ② 사 · U-81). Parts never use the browser's `title`:
// they declare the tooltip with data attributes (`tip(…)`), and one host, mounted once by the frame, draws it for
// the pointer and for the keyboard focus. Three lines: ① the name (+ shortcut) ② why it is off (only when it is)
// ③ the one-line meaning. Shown 0.5 s after; any key closes it and still does its own work (UI_06 Q8).
import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';

import { adoptTitles, setTipHost } from './tipAt';
import { TIP_DELAY, TIP_HIDE, type TipText } from './tipProps';

const GAP = 14;

type Shown = { t: TipText; x: number; y: number };

function read(el: Element): TipText | null {
  const name = el.getAttribute('data-tip');
  if (!name) return null;
  if (el.getAttribute('data-tip-cut') === '1' && el.scrollWidth <= el.clientWidth) return null; // not cut: nothing to add
  return { name, key: el.getAttribute('data-tip-key') ?? undefined, off: el.getAttribute('data-tip-off') ?? undefined, one: el.getAttribute('data-tip-one') ?? undefined, note: el.getAttribute('data-tip-note') ?? undefined };
}

/** Mount once inside the frame's root. */
export function TipHost() {
  const [shown, setShown] = useState<Shown | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const at = useRef<{ wait?: number; up: boolean }>({ up: false });
  useEffect(() => { // (step 8: tipAt — a window's drawing)
    const a = at.current;
    setTipHost((t, x, y) => {
      window.clearTimeout(a.wait);
      if (!t) { a.up = false; setShown(null); return; }
      const show = () => { a.up = true; setShown({ t, x: x + GAP, y: y + GAP }); };
      if (a.up) show(); else a.wait = window.setTimeout(show, TIP_DELAY);
    });
    return () => { setTipHost(null); window.clearTimeout(a.wait); };
  }, []);
  const st = useRef<{ wait?: number; hide?: number; on: Element | null; over: boolean }>({ on: null, over: false });

  useEffect(() => {
    const s = st.current;
    const clear = () => { window.clearTimeout(s.wait); window.clearTimeout(s.hide); };
    const close = () => { clear(); s.on = null; setShown(null); };
    const open = (el: Element, x: number, y: number) => {
      clear();
      s.on = el;
      s.wait = window.setTimeout(() => {
        const t = read(el);
        if (!t || s.on !== el) return;
        setShown({ t, x, y });
        if (!t.off) s.hide = window.setTimeout(() => { if (!s.over) close(); }, TIP_HIDE);
      }, TIP_DELAY);
    };
    const target = (n: EventTarget | null) => (n instanceof Element ? n.closest('[data-tip]') : null);
    const over = (e: PointerEvent) => {
      if (box.current?.contains(e.target as Node)) return;
      adoptTitles(e.target); // (S4-60: a window body's own `title` → this tooltip)
      const el = target(e.target);
      if (el === s.on) return;
      if (!el) { if (!s.over) close(); return; }
      open(el, e.clientX + GAP, e.clientY + GAP);
    };
    const focus = (e: FocusEvent) => {
      adoptTitles(e.target);
      const el = target(e.target);
      if (!el || !(e.target as Element).matches(':focus-visible')) return;
      const r = el.getBoundingClientRect();
      open(el, r.left, r.bottom + 6);
    };
    const blur = () => close();
    const key = () => close(); // any key closes; its own work goes on (never stopped here)
    document.addEventListener('pointerover', over);
    document.addEventListener('focusin', focus);
    document.addEventListener('focusout', blur);
    document.addEventListener('keydown', key, true);
    document.addEventListener('pointerdown', close, true);
    return () => {
      clear();
      document.removeEventListener('pointerover', over);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('focusout', blur);
      document.removeEventListener('keydown', key, true);
      document.removeEventListener('pointerdown', close, true);
    };
  }, []);

  // keep it on the screen: flip to the other side when it would go out
  useEffect(() => {
    const el = box.current;
    if (!el || !shown) return;
    const r = el.getBoundingClientRect();
    if (r.right > innerWidth - 4) el.style.left = `${Math.max(4, shown.x - r.width - GAP * 2)}px`;
    if (r.bottom > innerHeight - 4) el.style.top = `${Math.max(4, shown.y - r.height - GAP * 2)}px`;
  }, [shown]);

  if (!shown) return null;
  const { t } = shown;
  return (
    <div ref={box} className="core-tip" role="tooltip" data-area="tip" style={{ left: shown.x, top: shown.y }}
      onPointerEnter={() => { st.current.over = true; }} onPointerLeave={() => { st.current.over = false; setShown(null); st.current.on = null; }}>
      <div className="t-strong">{t.name}{t.key && <span className="t-label core-tip-key"> ({t.key})</span>}</div>
      {t.off && <div className="t-body core-tip-off"><Icon name="s-warn" size={16} />{t.off}</div>}
      {t.one && <div className="t-label">{t.one}</div>}
      {t.note && <div className="t-label core-tip-note"><Icon name="newwin" size={12} />{t.note}</div>}
    </div>
  );
}
