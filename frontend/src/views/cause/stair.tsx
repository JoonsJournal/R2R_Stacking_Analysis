// rc10 #12 (U-187 · 원인 분석 근거 풀이): the candidate's way as a staircase — 앞 (its side's prior ÷ candidates) → each evidence
// bundle (× 2 per point · ÷ for an opposing one) → 지금 (the estimated probability with its range). The weights are the server's
// steps (or the same steps counted as before for an older answer) — no new reckoning; the last column is the answer's p · range.
export type StairPt = { label: string; pts: number | null; w: number };

/** The points: 앞 then one per bundle (the weight after it). */
export function stairPts(st: { w0: number; steps: [string, number, number][] }): StairPt[] {
  return [{ label: '앞', pts: null, w: st.w0 }, ...st.steps.map(([b, p, w]) => ({ label: b, pts: p, w }))];
}

/** The log2 axis of the weights: whole steps around the smallest and the largest (never empty). */
export function stairAxis(pts: StairPt[]): [number, number] {
  const ls = pts.map((p) => Math.log2(Math.max(1e-9, p.w)));
  let lo = Infinity, hi = -Infinity;
  for (const v of ls) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!Number.isFinite(lo)) return [-1, 0];
  lo = Math.floor(lo); hi = Math.ceil(hi);
  return hi > lo ? [lo, hi] : [lo - 1, hi];
}

const LW = 300, H = 80, T = 8, CX = LW + 46, CW = 14; // (the steps' width · the drawing height · top · the 지금 column's x · width)

export function StairPicture({ st, p, pct, range }: { st: { w0: number; steps: [string, number, number][] }; p: number; pct: string; range: [number, number] | null }) {
  const pts = stairPts(st), [a0, a1] = stairAxis(pts), sw = LW / pts.length;
  const Y = (w: number) => T + 6 + (1 - (Math.log2(Math.max(1e-9, w)) - a0) / (a1 - a0)) * (H - 12); // (6 px off the column's ends)
  const P = (v: number) => T + (1 - Math.max(0, Math.min(1, v))) * H;
  const grid: number[] = []; for (let k = a0; k <= a1; k++) grid.push(k);
  let d = ''; pts.forEach((q, i) => { const y = Y(q.w); d += `${i ? 'L' : 'M'}${i * sw},${y} L${(i + 1) * sw},${y} `; });
  return (
    <svg width={CX + 90} height={T + H + 38} data-testid="cause-stair-svg" data-n={pts.length + 1} data-p={p} data-lo={range?.[0] ?? ''} data-hi={range?.[1] ?? ''} data-p-y={P(p)} style={{ display: 'block', margin: '4px 0' }}
      role="img" aria-label="근거 풀이 계단 — 앞 → 근거마다 → 지금">
      {grid.map((k) => <line key={k} x1={0} x2={LW} y1={Y(2 ** k)} y2={Y(2 ** k)} stroke="currentColor" strokeOpacity={0.1} />)}
      <path d={d} fill="none" stroke="currentColor" strokeWidth={2} />
      {pts.map((q, i) => (
        <g key={q.label + i} data-testid="cause-stair-pt" data-w={q.w} data-y={Y(q.w)}>
          <circle cx={(i + 0.5) * sw} cy={Y(q.w)} r={3.5} fill={q.pts == null ? 'currentColor' : q.pts > 0 ? '#2E7D32' : '#D100B0'} />
          {q.pts != null && <text x={(i + 0.5) * sw} y={Y(q.w) - 5} fontSize={12} textAnchor="middle" fill="currentColor">{q.pts > 0 ? `× ${2 ** q.pts}` : `÷ ${2 ** -q.pts}`}</text>}
          <text x={(i + 0.5) * sw} y={T + H + 14} fontSize={12} textAnchor="middle" fill="currentColor" fillOpacity={0.75}>{q.label.length > 8 ? `${q.label.slice(0, 7)}…` : q.label}<title>{q.label}</title></text>
        </g>))}
      <line x1={LW} x2={CX - 8} y1={Y(pts[pts.length - 1].w)} y2={P(p)} stroke="currentColor" strokeOpacity={0.35} strokeDasharray="3 3" />
      <rect x={CX} y={T} width={CW} height={H} fill="currentColor" fillOpacity={0.08} />
      {range && <rect data-testid="cause-stair-range" x={CX} y={P(range[1])} width={CW} height={Math.max(1, P(range[0]) - P(range[1]))} fill="currentColor" fillOpacity={0.3} />}
      <line x1={CX - 3} x2={CX + CW + 3} y1={P(p)} y2={P(p)} stroke="currentColor" strokeWidth={2.5} data-testid="cause-stair-now" />
      <text x={CX + CW + 6} y={P(p) + 4} fontSize={12} fill="currentColor" fontWeight={700}>{pct}</text>{/* (the answer's own words — rounded as the text line) */}
      <text x={CX + CW / 2} y={T + H + 14} fontSize={12} textAnchor="middle" fill="currentColor" fillOpacity={0.75}>지금</text>
      <text x={CX + CW + 6} y={T + 8} fontSize={12} fill="currentColor" fillOpacity={0.5}>100 %</text>
      <text x={CX + CW + 6} y={T + H} fontSize={12} fill="currentColor" fillOpacity={0.5}>0</text>
      <text x={0} y={T + H + 33} fontSize={12} fill="currentColor" fillOpacity={0.6}>읽는 법: 계단 = 무게(가는 금 한 칸 = 2 배) · 오른 칸 = 지금 추정 확률(띠 = 범위)</text>
    </svg>);
}
