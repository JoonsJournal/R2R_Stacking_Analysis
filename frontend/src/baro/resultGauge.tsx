// rc10 차례 30 ~ (U-187): one small gauge for the '결과' tabs — 'a / b' (a count of a whole, or a share) drawn as a filled
// track · its words beside it (the label · the numbers as the words said them). Nothing reckoned: a and b are the answer's.
import { gaugeFrac } from './eqResultPics';

export const GAUGE_W = 120;
export function Gauge({ a, b, label, value, testid, w = GAUGE_W, fill = 'var(--accent)', tip, mark }: { a: number; b: number; label: string; value: string; testid: string; w?: number; fill?: string; tip?: string; mark?: number }) {
  const f = gaugeFrac(a, b);
  return (
    <div data-testid={testid} data-a={a} data-b={b} className="t-label" style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '4px 12px', minWidth: 0 }}>
      {label && <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0, flex: '0 1 auto' }} title={label}>{label}</span>}
      <svg width={w} height={12} data-testid={`${testid}-svg`} data-w={w} style={{ display: 'block', flex: 'none' }} role="img" aria-label={`${label || tip || ''} ${value}`}>
        {tip && <title>{tip}</title>}
        <rect x={0} y={1} width={w} height={10} rx={2} fill="currentColor" fillOpacity={0.15} />
        <rect data-testid={`${testid}-fill`} data-f={f} x={0} y={1} width={f * w} height={10} rx={2} fill={fill} />
        {mark != null && <line data-testid={`${testid}-mark`} data-v={mark} x1={gaugeFrac(mark, b) * w} x2={gaugeFrac(mark, b) * w} y1={0} y2={12} stroke="var(--text-1)" strokeWidth={1.5} />}{/* (rc10 #14: a reference on the same scale — e.g. 1 = 기대) */}
      </svg>
      <span style={{ whiteSpace: 'nowrap', color: 'var(--text-1)', flex: 'none' }}>{value}</span>
    </div>);
}
