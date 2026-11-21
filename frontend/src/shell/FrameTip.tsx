// v0.7.0 H3 (docs/v070/V070_08 3.2 · 3.4, 검토 R1-5): the frame's buttons say their name · what they do · why they are off
// in 0.3 s — not the browser's slow title balloon. Any element with a title inside the frame (title bar, ribbon, explorer,
// document tabs, status line, detail window) gets this tip; its title moves to data-tip while the pointer is on it.
import { useEffect, useRef, useState } from 'react';

const FRAME = '.ns-title, .ns-ribbon, .ns-explorer, .ns-dtabs, .ns-status, .ns-detail';
const DELAY = 300;

export function FrameTip() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  const cur = useRef<{ el: Element; t: number } | null>(null);
  useEffect(() => {
    const hide = () => {
      const c = cur.current;
      if (c) { window.clearTimeout(c.t); const t = c.el.getAttribute('data-tip'); if (t != null && !c.el.hasAttribute('title')) c.el.setAttribute('title', t); }
      cur.current = null; setTip(null);
    };
    const over = (e: PointerEvent) => {
      const t = e.target instanceof Element ? e.target : null;
      const el = t?.closest('[title], [data-tip]');
      if (!el || !el.closest(FRAME)) { if (cur.current) hide(); return; }
      if (cur.current?.el === el) return;
      hide();
      const text = el.getAttribute('title') ?? el.getAttribute('data-tip') ?? '';
      if (!text.trim()) return;
      el.setAttribute('data-tip', text);
      el.removeAttribute('title'); // (no second, slower balloon from the browser)
      const x = e.clientX, y = e.clientY;
      cur.current = { el, t: window.setTimeout(() => setTip({ text, x, y }), DELAY) };
    };
    const move = (e: PointerEvent) => { if (cur.current) setTip((p) => (p ? { ...p, x: e.clientX, y: e.clientY } : p)); };
    window.addEventListener('pointerover', over, true);
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerdown', hide, true);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('wheel', hide, { capture: true, passive: true }); // (H3-7: a wheel over what does not scroll)
    window.addEventListener('keydown', hide, true);
    return () => {
      hide();
      window.removeEventListener('pointerover', over, true);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', hide, true);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('wheel', hide, true);
      window.removeEventListener('keydown', hide, true);
    };
  }, []);
  if (!tip) return null;
  const w = Math.min(420, window.innerWidth - 16);
  const left = tip.x + 14 + w > window.innerWidth ? Math.max(8, tip.x - 14 - w) : tip.x + 14;
  const below = tip.y + 18 + 80 < window.innerHeight;
  return (
    <div className="ns-tip" role="tooltip" data-testid="frame-tip" style={{ left, top: below ? tip.y + 18 : undefined, bottom: below ? undefined : window.innerHeight - tip.y + 10, maxWidth: w }}>
      {tip.text.split('\n').map((l, i) => <div key={i} className={i === 0 ? 'b' : l.startsWith('—') ? 'why' : ''}>{l}</div>)}
    </div>
  );
}
