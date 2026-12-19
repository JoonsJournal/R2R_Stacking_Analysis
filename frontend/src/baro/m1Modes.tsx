// rc10 #2 (U-187 · 판 8): the growth modes' eight numbers (modes.g — the rate per layer) as small bars, now → assumed on one scale ·
// only the changed ones strong. No new reckoning: the answer's own numbers (data-v · data-now).
import { t } from '../core/terms';

export type ModeRow = { k: string; now: number | null; after: number | null; changed: boolean };

/** The rows · one scale (the largest |value| of both sides) · changed = the two differ by more than a hundredth of the scale. */
export function modeRows(keys: string[], now: Record<string, number | null> | undefined, after: Record<string, number | null> | undefined): { rows: ModeRow[]; top: number } {
  const v = (r: Record<string, number | null> | undefined, k: string) => (r && r[k] != null && Number.isFinite(r[k] as number) ? (r[k] as number) : null);
  const top = keys.reduce((m, k) => Math.max(m, Math.abs(v(now, k) ?? 0), Math.abs(v(after, k) ?? 0)), 0) || 1;
  const rows = keys.map((k) => { const a = v(now, k), b = v(after, k);
    return { k, now: a, after: b, changed: a != null && b != null ? Math.abs(b - a) > top / 100 : a !== b }; });
  return { rows, top };
}

export function M1Modes({ keys, now, after, colNow, colAfter, width = 420 }: { keys: string[]; now?: Record<string, number | null>; after?: Record<string, number | null>; colNow: string; colAfter: string; width?: number }) {
  const { rows, top } = modeRows(keys, now, after);
  const x0 = 34, mid = x0 + (width - x0 - 60) / 2, half = (width - x0 - 60) / 2, X = (v: number) => mid + (v / top) * half, h = 18;
  return (
    <div data-testid="whatif-m1bar-modes" style={{ width }}>
      <div className="small" style={{ color: 'var(--text-2)' }}>{t('baro.wi.m1bar.modes')}</div>
      <svg width={width} height={rows.length * h + 6} data-testid="whatif-m1bar-modes-svg">
        <line x1={mid} x2={mid} y1={0} y2={rows.length * h} stroke="currentColor" strokeOpacity={0.3} />
        {rows.map((r, i) => { const y = i * h + 3, op = r.changed ? 1 : 0.35;
          return (
            <g key={r.k} data-testid="whatif-m1bar-mode" data-k={r.k} data-v={r.after ?? ''} data-now={r.now ?? ''} data-changed={r.changed ? 1 : 0} opacity={op}>
              <text x={x0 - 4} y={y + 11} fontSize={11} textAnchor="end" fill="currentColor">{r.k}</text>
              {r.now != null && <rect x={Math.min(mid, X(r.now))} y={y + 1} width={Math.max(0.5, Math.abs(X(r.now) - mid))} height={5} fill={colNow} />}
              {r.after != null && <rect x={Math.min(mid, X(r.after))} y={y + 7} width={Math.max(0.5, Math.abs(X(r.after) - mid))} height={7} fill={colAfter} />}
              <text x={width - 56} y={y + 11} fontSize={10} fill="currentColor">{r.after == null ? '—' : r.after.toFixed(2)}</text>
            </g>);
        })}
      </svg>
    </div>);
}
