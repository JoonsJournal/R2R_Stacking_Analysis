// A label cut in the middle when it does not fit (review S4-49 — the tree's names at 1366): the full name in the
// frame's tooltip. Measured with the label's own font; again when its box changes.
import { useLayoutEffect, useRef, useState } from 'react';
import { midCut } from './midCut';
import { tip } from './tipProps';

let pen: CanvasRenderingContext2D | null = null;

export function MidText({ text, className }: { text: string; className: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(text);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const fit = () => {
      const w = el.clientWidth;
      if (!w) return;
      const cs = getComputedStyle(el);
      pen ??= document.createElement('canvas').getContext('2d');
      if (!pen) return;
      pen.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      if (pen.measureText(text).width <= w) { setShown(text); return; }
      let lo = 1, hi = text.length - 1;
      while (lo < hi) { const m = Math.ceil((lo + hi) / 2); if (pen.measureText(midCut(text, m)).width <= w) lo = m; else hi = m - 1; }
      setShown(midCut(text, lo));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text]);
  return <span ref={ref} className={className} {...(shown !== text ? tip({ name: text }) : {})} data-full={shown !== text ? text : undefined}>{shown}</span>;
}
