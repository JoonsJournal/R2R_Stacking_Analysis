// 상자 · 능선 · 밀도 걸음 2 (S7_rc6_걸음0_상자_능선_밀도 §3): density — 1D (a distribution's curve: Gaussian smoothing, width
// 0.9 × min(σ, IQR ÷ 1.34) × n^(−1/5) on 128 points, area 1; under 30 values or no width: none — the caller draws a rug and
// '표본 적음') and 2D (a point plot's ground: the visible range in 48 × 32 cells counted again on each zoom — one colour from
// faint to dark on a log scale, 0 transparent; only over 300 visible points). Nothing random · nothing reckoned elsewhere.
import { quantile } from './box';

export const KDE_MIN = 30, GRID = 128, NX = 48, NY = 32, BG_MIN = 300;

/** The 1D curve over [lo, hi] (default: the values ± 3 widths) — area 1; too few values or no width: null. */
export function kde1d(values: number[], lo?: number, hi?: number, n = GRID): { x: number[]; y: number[]; bw: number } | null {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (v.length < KDE_MIN) return null;
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  const sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (v.length - 1));
  const iqr = quantile(v, 0.75) - quantile(v, 0.25);
  const m = Math.min(sd, iqr / 1.34 || sd);
  const bw = 0.9 * m * v.length ** -0.2;
  if (!(bw > 0)) return null;
  const a = lo ?? v[0] - 3 * bw, b = hi ?? v[v.length - 1] + 3 * bw, dx = (b - a) / (n - 1);
  const x = Array.from({ length: n }, (_, i) => a + i * dx);
  const c = 1 / (v.length * bw * Math.sqrt(2 * Math.PI));
  const y = x.map((t) => c * v.reduce((s, u) => s + Math.exp(-0.5 * ((t - u) / bw) ** 2), 0));
  const area = y.reduce((s, q, i) => s + (i ? ((q + y[i - 1]) / 2) * dx : 0), 0);
  return { x, y: area > 0 ? y.map((q) => q / area) : y, bw };
}

/** The 2D counts of the points inside [x0, x1] × [y0, y1] — nx × ny cells (row 0 at y0). */
export function grid2d(pts: [number, number][], x0: number, x1: number, y0: number, y1: number, nx = NX, ny = NY): { n: number[][]; max: number; inside: number } {
  const n = Array.from({ length: ny }, () => new Array<number>(nx).fill(0));
  let max = 0, inside = 0;
  const fx = nx / (x1 - x0 || 1), fy = ny / (y1 - y0 || 1);
  for (const [x, y] of pts) {
    if (!(x >= x0 && x <= x1 && y >= y0 && y <= y1)) continue;
    const i = Math.min(nx - 1, Math.floor((x - x0) * fx)), j = Math.min(ny - 1, Math.floor((y - y0) * fy));
    n[j][i] += 1; inside += 1; if (n[j][i] > max) max = n[j][i];
  }
  return { n, max, inside };
}

/** A cell's count → its strength 0 … 1 on a log scale (0 → 0 · the most → 1). */
export const strength = (c: number, max: number) => (c <= 0 || max <= 0 ? 0 : Math.log1p(c) / Math.log1p(max));

/** The ground of a point plot (SVG cells — over BG_MIN visible points only; the caller draws the sparse points above it). */
export function DensityGround({ pts, x0, x1, y0, y1, X, Y, color, testid = 'density-ground' }: { pts: [number, number][]; x0: number; x1: number; y0: number; y1: number;
  X: (v: number) => number; Y: (v: number) => number; color: string; testid?: string }) {
  const g = grid2d(pts, x0, x1, y0, y1);
  if (g.inside <= BG_MIN) return null;
  const cw = (x1 - x0) / NX, ch = (y1 - y0) / NY;
  return (
    <g data-testid={testid} data-max={g.max} data-inside={g.inside} pointerEvents="none">
      {g.n.flatMap((row, j) => row.map((c, i) => (c > 0 ? (
        <rect key={`${i}.${j}`} x={X(x0 + i * cw)} y={Y(y0 + (j + 1) * ch)} width={Math.max(0.5, X(x0 + (i + 1) * cw) - X(x0 + i * cw))} height={Math.max(0.5, Y(y0 + j * ch) - Y(y0 + (j + 1) * ch))}
          fill={color} opacity={0.08 + 0.72 * strength(c, g.max)}><title>{`점 ${c}`}</title></rect>) : null)))}
    </g>);
}

/** Whether a point sits in a sparse cell (fewer than 2 points there) — shown over the ground ('튀는 것은 점이 말함'). */
export function sparse(pts: [number, number][], x0: number, x1: number, y0: number, y1: number): boolean[] {
  const g = grid2d(pts, x0, x1, y0, y1), fx = NX / (x1 - x0 || 1), fy = NY / (y1 - y0 || 1);
  return pts.map(([x, y]) => { if (!(x >= x0 && x <= x1 && y >= y0 && y <= y1)) return true; const i = Math.min(NX - 1, Math.floor((x - x0) * fx)), j = Math.min(NY - 1, Math.floor((y - y0) * fy)); return g.n[j][i] < 2; });
}
