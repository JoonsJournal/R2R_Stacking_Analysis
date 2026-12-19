// 걸음 0 판 8 §2 (rc9): the margin line of one bar under M1 — x = the layer · y = margin % · now (faint thick, orange) · assumed (blue
// dotted) · the bar's A · B · C limits dashed · the first layer the grade left A: a small tick (now orange · assumed blue). The same
// two lines (a 180° turn) → one line and the said line. The answer's `margin_line` only (judge.rejudge's own per-layer margin).
import { t } from '../core/terms';

export type MarginLine = { z: number[]; now: (number | null)[]; after: (number | null)[]; limits: { A: number | null; B: number | null; C: number | null } };
const NOW = '#fb923c', ASSUMED = '#60a5fa';

/** The y range: the lines and the limits, padded 5 %. */
export function marginRange(m: MarginLine): [number, number] {
  const v = [...m.now, ...m.after, m.limits.A, m.limits.B, m.limits.C].filter((x): x is number => x != null && Number.isFinite(x));
  if (!v.length) return [0, 1];
  const lo = v.reduce((p, q) => Math.min(p, q), Infinity), hi = v.reduce((p, q) => Math.max(p, q), -Infinity), pad = Math.max(1e-6, (hi - lo) * 0.05);
  return [lo - pad, hi + pad];
}
export const sameLine = (m: MarginLine) => m.now.length === m.after.length && m.now.every((v, i) => v === m.after[i]);

export function M1MarginLine({ m, drop0, drop1, width = 300, height = 180 }: { m: MarginLine; drop0: number | null; drop1: number | null; width?: number; height?: number }) {
  const [lo, hi] = marginRange(m), z0 = m.z[0] ?? 1, z1 = m.z[m.z.length - 1] ?? 1;
  const X = (z: number) => 40 + ((z - z0) / Math.max(1, z1 - z0)) * (width - 50), Y = (v: number) => 8 + (1 - (v - lo) / (hi - lo)) * (height - 34);
  const path = (vs: (number | null)[]) => vs.map((v, i) => (v == null ? '' : `${i && vs[i - 1] != null ? 'L' : 'M'}${X(m.z[i]).toFixed(1)},${Y(v).toFixed(1)}`)).join('');
  const one = sameLine(m);
  return (
    <div data-testid="whatif-m1bar-margin" data-same={one ? '1' : '0'} style={{ width }}>
      <b>{t('baro.wi.m1bar.mlHead')}</b>
      <svg width={width} height={height} role="img" aria-label={t('baro.wi.m1bar.mlHead')}>
        {(['A', 'B', 'C'] as const).map((k) => (m.limits[k] == null ? null : <g key={k}>
          <line x1={40} x2={width - 10} y1={Y(m.limits[k]!)} y2={Y(m.limits[k]!)} stroke="currentColor" strokeOpacity={0.35} strokeDasharray="4 3" />
          <text x={width - 10} y={Y(m.limits[k]!) - 3} fontSize={12} textAnchor="end" fill="currentColor">{k}</text></g>))}{/* (the letters at the right end — the left keeps the % scale) */}
        <path d={path(m.now)} fill="none" stroke={NOW} strokeOpacity={0.45} strokeWidth={4} data-testid="whatif-m1bar-margin-now" />
        {!one && <path d={path(m.after)} fill="none" stroke={ASSUMED} strokeWidth={1.5} strokeDasharray="4 3" data-testid="whatif-m1bar-margin-after" />}
        {drop0 != null && <line x1={X(drop0)} x2={X(drop0)} y1={height - 30} y2={height - 22} stroke={NOW} strokeWidth={2} data-testid="whatif-m1bar-drop-now" />}
        {drop1 != null && <line x1={X(drop1)} x2={X(drop1)} y1={height - 30} y2={height - 22} stroke={ASSUMED} strokeWidth={2} data-testid="whatif-m1bar-drop-after" />}
        <text x={37} y={Y(hi) + 10} fontSize={12} textAnchor="end" fill="currentColor" fillOpacity={0.7}>{`${Math.round(hi)} %`}</text>
        <text x={37} y={Y(lo)} fontSize={12} textAnchor="end" fill="currentColor" fillOpacity={0.7}>{`${Math.round(lo)} %`}</text>
        <text x={40} y={height - 6} fontSize={12} fill="currentColor" fillOpacity={0.7}>{t('baro.wi.m1bar.mlX', { n: z1 })}</text>
      </svg>
      <div className="small" style={{ color: 'var(--text-2)' }}>{one ? t('baro.wi.m1bar.mlSame') : t('baro.wi.m1bar.mlKey')}</div>
    </div>
  );
}
