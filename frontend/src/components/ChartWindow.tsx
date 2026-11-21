// RC5 2.6 the window frame of the floating charts (④ FP 차트 창, ③ FP 연속 차트) — one part: the title row (moves the
// window), the head's own buttons, 📌 and ✕, the lower right corner sizes it (≥ 280 × 220), Esc (when focused) closes,
// a click brings it to the front, it stays inside the browser, and where it was is remembered (per id, this browser).
import { type ReactNode, useEffect, useLayoutEffect, useState } from 'react';
import { clampRect, loadRect, type Rect, saveRect } from '../lib/fpWindows';

export function ChartWindow({ id, title, initial, relayout = 0, z = 0, onFront, onClose, pin, head, children, testid = 'chart-window', titleTestid, resizeTestid, data, escCloses = true }: {
  id: string; // the remembered place's key
  title: ReactNode;
  initial: () => Rect; // where it opens when never moved
  relayout?: number; // a bump places it at `initial` again (unless the viewer moved it)
  z?: number; onFront?: () => void; onClose: () => void;
  pin?: { on: boolean; set: (v: boolean) => void; tip: string }; // 📌 keep it where it is (a bar · rolls)
  head?: ReactNode; // the head's own items (before 📌 ✕)
  children: (size: { w: number; h: number }) => ReactNode;
  testid?: string; titleTestid?: string; resizeTestid?: string; data?: Record<string, string | number>;
  escCloses?: boolean; // (RC8 B36 · Q44: false for ③'s chart windows — there Esc is the chart's: it lets go of the span, then the point)
}) {
  const [rect, setRect] = useState<Rect>(() => loadRect(id) ?? initial());
  useLayoutEffect(() => { if (!loadRect(id)?.moved) setRect(clampRect(initial())); }, [relayout]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {  // kept inside when the browser gets smaller
    const onR = () => setRect((r) => clampRect(r));
    window.addEventListener('resize', onR);
    return () => window.removeEventListener('resize', onR);
  }, []);
  const drag = (mode: 'move' | 'size') => (e: React.PointerEvent) => {
    e.preventDefault();
    onFront?.();
    const s0 = { ...rect }, x0 = e.clientX, y0 = e.clientY;
    const mv = (ev: PointerEvent) => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      setRect(clampRect(mode === 'move' ? { ...s0, x: s0.x + dx, y: s0.y + dy } : { ...s0, w: s0.w + dx, h: s0.h + dy }));
    };
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
      setRect((r) => { saveRect(id, { ...r, moved: true }); return r; });
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  };
  const dataAttrs = Object.fromEntries(Object.entries(data ?? {}).map(([k, v]) => [`data-${k}`, v]));
  return (
    <div className="fp-win panel chart-window" data-testid={testid} data-place="float" tabIndex={0} {...dataAttrs}
      style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h, zIndex: 50 + z }}
      onPointerDown={() => onFront?.()} onKeyDown={(e) => { if (escCloses && e.key === 'Escape') onClose(); }}>
      <div className="fp-title row" onPointerDown={drag('move')} data-testid={titleTestid}>
        {title}
        <span style={{ marginLeft: 'auto' }} />
        <span className="row" style={{ gap: 2 }} onPointerDown={(e) => e.stopPropagation()}>
          {head}
          {pin && <button type="button" className={`btn sm${pin.on ? ' primary' : ''}`} title={pin.tip} data-testid={`${testid}-pin`} onClick={() => pin.set(!pin.on)}>📌</button>}
          <button type="button" className="btn sm" aria-label="창 닫기" data-testid={testid === 'fp-window' ? 'fp-close' : `${testid}-close`} onClick={onClose}>✕</button>
        </span>
      </div>
      {children({ w: rect.w, h: rect.h })}
      <div className="fp-resize" onPointerDown={drag('size')} data-testid={resizeTestid} />
    </div>
  );
}
