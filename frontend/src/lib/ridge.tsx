// 상자 · 능선 · 밀도 걸음 4 (S7_rc6_걸음0_상자_능선_밀도 §2): the ridge — a row per curve on one shared x axis, bottom to top in
// the order given (the caller's: time first — the old at the bottom), each rising up to 60 % into the row above, filled under
// with the board's colour so the rows behind are hidden. ONE height scale for every row (never each its own) — the corner's
// '↕ n' bar says it; the exact numbers are in the tooltip. Up to 40 rows (more: evenly thinned, the first and last kept —
// '40 / n 줄'). A row whose middle moved more than 95 % of the steps from the row below gets a small ◂ (where the shape changes
// — never a verdict). Hover: the row darker with its middle and peak · press: onRow (data-nav-skip).
import { quantile } from './box';

export type RidgeRow = { key: string; label: string; x: number[]; y: number[]; color?: string };
export const MAX_ROWS = 40, OVER = 0.6;

/** The rows kept (evenly — the first and last always) when there are more than MAX_ROWS. */
export function thin<T>(rows: T[], max = MAX_ROWS): T[] {
  if (rows.length <= max) return rows;
  const idx = new Set<number>(); for (let k = 0; k < max; k++) idx.add(Math.round((k * (rows.length - 1)) / (max - 1)));
  return rows.filter((_, i) => idx.has(i));
}

const mid = (ys: number[]) => { const s = ys.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? quantile(s, 0.5) : NaN; };

/** The rows whose middle moved from the row below more than 95 % of all such steps (◂) — none under four rows. */
export function changed(rows: RidgeRow[]): boolean[] {
  const m = rows.map((r) => mid(r.y)), d = m.map((v, i) => (i ? Math.abs(v - m[i - 1]) : NaN));
  const steps = d.filter(Number.isFinite).sort((a, b) => a - b);
  if (steps.length < 3) return rows.map(() => false);
  const cut = quantile(steps, 0.95);
  return d.map((v) => Number.isFinite(v) && v > cut);
}

/** The one height scale: each row from its own lowest value · the tallest row's rise = (1 + OVER) row steps. */
export function scaleOf(rows: RidgeRow[], step: number): { k: number; span: number } {
  const span = rows.reduce((a, r) => { const v = r.y.filter(Number.isFinite); return v.length ? Math.max(a, v.reduce((p, q) => Math.max(p, q), -Infinity) - v.reduce((p, q) => Math.min(p, q), Infinity)) : a; }, 0);
  return { k: span > 0 ? ((1 + OVER) * step) / span : 0, span };
}

export function Ridge({ rows: all, width, height, x0, x1, unit = '', board = 'var(--bg, #fff)', ink = 'currentColor', picked, onRow, testid = 'ridge', fmt = (v: number) => v.toFixed(2) }: {
  rows: RidgeRow[]; width: number; height: number; x0: number; x1: number; unit?: string; board?: string; ink?: string; picked?: string | null;
  onRow?: (key: string) => void; testid?: string; fmt?: (v: number) => string;
}) {
  const rows = thin(all), L = 90, R = 12, T = 10, B = 20, n = rows.length;
  if (!n) return null;
  const step = (height - T - B) / (n + OVER), { k, span } = scaleOf(rows, step), ch = changed(rows);
  const X = (v: number) => L + ((v - x0) / (x1 - x0 || 1)) * (width - L - R);
  const base = (i: number) => height - B - i * step; // (row i's baseline — 0 at the bottom)
  const bar = span > 0 ? Math.max(1e-9, step / k) : 0;
  return (
    <svg width={width} height={height} data-testid={testid} data-rows={n} data-of={all.length} role="img" aria-label="한 줄 = 롤 하나 · 아래가 옛 것 · 높이는 구석의 자">
      <title>{'한 줄 = 롤 하나 · 아래가 옛 것 · 높이는 구석의 자'}</title>
      {[...rows.keys()].reverse().map((i) => { const r = rows[i], lo = r.y.filter(Number.isFinite).reduce((a, b) => Math.min(a, b), Infinity);
        const pts = r.x.map((x, j) => (Number.isFinite(r.y[j]) && x >= x0 && x <= x1 ? [X(x), base(i) - (r.y[j] - lo) * k] : null)).filter((p): p is number[] => !!p);
        if (pts.length < 2) return null;
        const line = pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
        const on = picked === r.key, m = mid(r.y), peak = r.y.filter(Number.isFinite).reduce((a, b) => Math.max(a, b), -Infinity);
        return (
          <g key={r.key} data-testid="ridge-row" data-key={r.key} data-picked={on ? 1 : 0} data-changed={ch[i] ? 1 : 0} data-nav-skip="" style={{ cursor: onRow ? 'pointer' : undefined }} onClick={() => onRow?.(r.key)} className="ridge-row">
            <title>{`${r.label} · 가운데 ${fmt(m)}${unit} · 가장 큰 곳 ${fmt(peak)}${unit}`}</title>
            <polygon points={`${pts[0][0]},${base(i)} ${line} ${pts[pts.length - 1][0]},${base(i)}`} fill={board} fillOpacity={0.85} />
            <polyline points={line} fill="none" stroke={r.color ?? ink} strokeWidth={on ? 2.5 : 1.5} />
            <text x={L - 6} y={base(i)} fontSize={10} textAnchor="end" fill={ink}>{r.label}</text>
            {ch[i] && <text data-testid="ridge-changed" x={2} y={base(i)} fontSize={10} fill={ink}>◂</text>}
          </g>); })}
      {bar > 0 && <g data-testid="ridge-scale"><line x1={width - R - 2} x2={width - R - 2} y1={T} y2={T + step} stroke={ink} strokeWidth={2} />
        <text x={width - R - 6} y={T + step / 2 + 3} fontSize={10} textAnchor="end" fill={ink}>{`↕ ${fmt(bar)}${unit}`}</text></g>}
      {all.length > n && <text x={L} y={height - 4} fontSize={10} fill={ink} data-testid="ridge-thin">{`${n} / ${all.length} 줄`}</text>}
    </svg>);
}
