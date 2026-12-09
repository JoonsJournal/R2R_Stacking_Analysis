// 7-나 R3 (S7_rc6_걸음0_7나 §3-4 · 공통 §2): the reference band behind a chart — two widths (5 ~ 95 % faint · 25 ~ 75 %
// darker) and the middle line, named '설비 × 모델의 보통' with the count in its tooltip. The numbers are the server's
// (app/ctxband — numpy linear, as lib/box); here only drawn. 영향 보기 ⑤ uses one width of it (`one`).

export type RefQ = { q05: number; q25: number; q50: number; q75: number; q95: number; n: number };
/** The server's ctx.band data (ready): per row · signal the g and d · the misc rows · how many rolls and bars. */
export type RefBands = { rows: Record<string, { g?: RefQ | null; d?: RefQ | null }>; cams: Record<string, { g?: RefQ | null; d?: RefQ | null }>;
  misc: Record<string, RefQ | null>; rolls: number; of: number; bars: number };

const INK = 'currentColor'; // (검토 S7-152 §3-2: the text's colour — dark on light, light on the dark theme)

/** The band over x0 … x1 in a chart whose value → y is `y` (clamped by the chart). Nothing when the numbers are missing. */
export function RefBand({ q, y, x0, x1, tip, one = false, testid = 'ref-band' }: { q: RefQ | null | undefined; y: (v: number) => number; x0: number; x1: number;
  tip: string; one?: boolean; testid?: string }) {
  if (!q || ![q.q05, q.q25, q.q50, q.q75, q.q95].every(Number.isFinite)) return null;
  const box = (a: number, b: number) => { const t = Math.min(y(a), y(b)), h = Math.abs(y(a) - y(b)); return { y: t, height: Math.max(0.5, h) }; };
  return (
    <g data-testid={testid} data-n={q.n} pointerEvents="none">
      <title>{tip}</title>
      {!one && <rect x={x0} width={Math.max(0, x1 - x0)} {...box(q.q05, q.q95)} fill={INK} opacity={0.12} />}
      <rect x={x0} width={Math.max(0, x1 - x0)} {...box(q.q25, q.q75)} fill={INK} opacity={0.24} />
      <line x1={x0} x2={x1} y1={y(q.q50)} y2={y(q.q50)} stroke={INK} strokeOpacity={0.6} strokeDasharray="4 3" />
    </g>);
}
