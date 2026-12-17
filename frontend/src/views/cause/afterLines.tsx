// 걸음 0 견줌줄 §3 (rc9 · step 2 · switch cardcmp): 판 4 '쉼 뒤에도 같은가' from the answer's `after` — per start kind (the roll's
// first bar · after a long stop · after a short stop — the group's middle minutes split them) the middle |D − the settled level| over
// the next 12 bars with its 25 ~ 75 % band. Three on one picture: the roll's start orange thick · long blue · short grey dotted.
// Fewer than 3 starts: no line, '(n 2 — 적음)' in the legend. The answer's numbers only (U-93: no probability · hypothesis touched).
import { PLATE_BL, PLATE_OR } from '../../lib/cardPlate';

export type AfterLine = { n: number; med: number[] | null; q25: number[] | null; q75: number[] | null; min_from?: number; min_to?: number };
export type After = { start: AfterLine; long: AfterLine; short: AfterLine; min_minutes?: number };
type Words = { aria: string; x: string; start: (n: number) => string; long: (m: number, n: number) => string; short: (lo: number, hi: number, n: number) => string; few: (n: number) => string };

/** The picture's top: the largest q75 (else med) over the three lines — 0 at the bottom. */
export function afterTop(a: After): number {
  const v = (['start', 'long', 'short'] as const).flatMap((k) => (a[k].q75 ?? a[k].med ?? [])).filter((x) => Number.isFinite(x));
  return Math.max(1e-6, ...v);
}

export function AfterLines({ a, words, width = 360, height = 170 }: { a: After; words: Words; width?: number; height?: number }) {
  const top = afterTop(a), K = 12, X = (j: number) => 34 + (j / (K - 1)) * (width - 150), Y = (v: number) => 10 + (1 - Math.min(1, Math.max(0, v / top))) * (height - 40);
  const path = (d: number[]) => d.map((v, j) => (Number.isFinite(v) ? `${j && Number.isFinite(d[j - 1]) ? 'L' : 'M'}${X(j).toFixed(1)},${Y(v).toFixed(1)}` : '')).join('');
  const band = (lo: number[], hi: number[]) => {
    const up = hi.map((v, j) => [X(j), Y(v)] as const).filter(([, y]) => Number.isFinite(y)), dn = lo.map((v, j) => [X(j), Y(v)] as const).filter(([, y]) => Number.isFinite(y)).reverse();
    return up.length && dn.length ? `M${[...up, ...dn].map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}Z` : '';
  };
  const kinds = [
    { k: 'start' as const, c: PLATE_OR, w: 3, dash: undefined, word: words.start(a.start.n) },
    { k: 'long' as const, c: PLATE_BL, w: 2, dash: undefined, word: words.long(a.long.min_from ?? a.min_minutes ?? 10, a.long.n) },
    { k: 'short' as const, c: 'currentColor', w: 1.5, dash: '3 3', word: words.short(a.min_minutes ?? 10, a.short.min_to ?? a.min_minutes ?? 10, a.short.n) },
  ];
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} role="img" aria-label={words.aria} data-testid="settle-after">
      <line x1={30} x2={X(K - 1)} y1={Y(0)} y2={Y(0)} stroke="currentColor" strokeOpacity={0.3} />
      {kinds.map(({ k, c }) => (a[k].q25 && a[k].q75 ? <path key={`b${k}`} d={band(a[k].q25!, a[k].q75!)} fill={c} fillOpacity={0.12} stroke="none" /> : null))}
      {kinds.map(({ k, c, w, dash }) => (a[k].med ? <path key={k} d={path(a[k].med!)} fill="none" stroke={c} strokeWidth={w} strokeDasharray={dash} data-testid={`settle-after-${k}`} /> : null))}
      {kinds.map(({ k, c, word }, i) => (
        <text key={`t${k}`} x={X(K - 1) + 10} y={20 + i * 16} fontSize={10} fill={c} data-testid={`settle-after-legend-${k}`}>{a[k].n < 3 ? `${word} ${words.few(a[k].n)}` : word}</text>))}
      <text x={30} y={Y(top) + 4} fontSize={10} textAnchor="end" fill="currentColor">{top.toFixed(1)}</text>
      <text x={30} y={Y(0) + 4} fontSize={10} textAnchor="end" fill="currentColor">0</text>
      <text x={34} y={height - 8} fontSize={10} fill="currentColor" fillOpacity={0.7}>{words.x}</text>
    </svg>
  );
}
