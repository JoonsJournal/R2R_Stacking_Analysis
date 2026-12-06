// 검토 S7-120 §2: the corner's '범위 밖 n 개' on a backing of the panel's colour (85 %) — it never sits unreadable over points or a
// line. Width estimated from the characters (Hangul ~1 em, the rest ~0.6 em). Old frame safe (no core here).
export function ZoomNote({ x, y, text, fill, size = 10, testid = 'zoom-out-note' }: { x: number; y: number; text: string; fill: string; size?: number; testid?: string }) {
  const w = [...text].reduce((s, ch) => s + (ch.charCodeAt(0) >= 0x1100 ? size : size * 0.6), 0) + 6, h = size + 5;
  return (
    <g data-testid={`${testid}-g`}>
      <rect x={x - w + 3} y={y - size - 1} width={w} height={h} rx={2} style={{ fill: 'var(--surface-1, var(--panel, #fff))', fillOpacity: 0.85 }} />
      <text x={x} y={y} fontSize={size} textAnchor="end" fill={fill} data-testid={testid}>{text}</text>
    </g>
  );
}
