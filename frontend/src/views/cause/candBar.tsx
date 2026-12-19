// rc10 #32 · 차례 35 (U-187): a candidate's estimated probability as one small bar — the fill and ● at p, the whisker's ends at its
// range (the answer's range_p — the numbers its range words are built from). One component for 원인 분석's candidates and the
// roll diagnosis' (DiagPanel ④). The words stay in the balloon. Nothing reckoned.
import { candGeom } from './checkFirst';

export const CAND_W = 80;
export const CAND_SIDE_COLOR = { equip: '#804038', roll: '#243B6B', camera: '#6B7280' } as const; // (원인 분석's SIDE_COLOR — 밤색 · 남색 · 회색)
export function CandBar({ p, range, color, words, faint = false, w = CAND_W }: { p: number; range?: [number, number] | null; color: string;
  words: string; faint?: boolean; w?: number }) {
  const g = candGeom(p, range, w);
  return (
    <svg width={w + 6} height={14} data-testid="cand-bar" data-p={p} data-lo={range?.[0] ?? ''} data-hi={range?.[1] ?? ''} data-w={w}
      style={{ flex: 'none', verticalAlign: 'middle' }} role="img" aria-label={words}><title>{words}</title>
      <rect x={3} y={3} width={w} height={8} fill="none" stroke="var(--border, #C8CDD3)" strokeWidth={1} />
      <rect data-testid="cand-bar-fill" x={3} y={3} width={g.dot} height={8} fill={faint ? '#9AA3AF' : color} fillOpacity={0.75} />
      {g.lo != null && g.hi != null && <line data-testid="cand-bar-range" x1={3 + g.lo} x2={3 + g.hi} y1={7} y2={7} stroke="currentColor" strokeWidth={1.4} />}
      {g.lo != null && g.hi != null && [g.lo, g.hi].map((x, i) => <line key={i} x1={3 + x} x2={3 + x} y1={3} y2={11} stroke="currentColor" strokeWidth={1.4} />)}
      <circle data-testid="cand-bar-dot" cx={3 + g.dot} cy={7} r={3} fill="currentColor" />
    </svg>);
}
