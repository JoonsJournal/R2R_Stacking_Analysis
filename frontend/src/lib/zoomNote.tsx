// 검토 S7-120 §2: the corner's '범위 밖 n 개' on a backing of the panel's colour (85 %) — it never sits unreadable over points or a
// line. The backing is the text's own measured width (검토 S7-121: an estimate ran past the text's start — a darker block showed
// there); until measured, an estimate (Hangul ~1 em, the rest ~0.6 em). Old frame safe (no core here).
import { useLayoutEffect, useRef, useState } from 'react';

export function ZoomNote({ x, y, text, fill, size = 10, testid = 'zoom-out-note' }: { x: number; y: number; text: string; fill: string; size?: number; testid?: string }) {
  const ref = useRef<SVGTextElement | null>(null);
  const [tw, setTw] = useState<number | null>(null);
  useLayoutEffect(() => { const el = ref.current; if (el) { try { setTw(el.getComputedTextLength()); } catch { setTw(null); } } }, [text, size]);
  const est = [...text].reduce((s, ch) => s + (ch.charCodeAt(0) >= 0x1100 ? size : size * 0.6), 0);
  const w = (tw ?? est) + 6, h = size + 5;
  return (
    <g data-testid={`${testid}-g`}>
      <rect x={x - w + 3} y={y - size - 1} width={w} height={h} rx={2} style={{ fill: 'var(--surface-1, var(--panel, #fff))', fillOpacity: 0.85 }} />
      <text ref={ref} x={x} y={y} fontSize={size} textAnchor="end" fill={fill} data-testid={testid}>{text}</text>
    </g>
  );
}
