// 검토 S7-96a §2-2: one roll band for every phenomenon — rows (names) × cells (rolls in time order, a tick where the day
// changes) × a state (a colour and a pattern — never colour alone) · a tooltip per cell · a cell pressed (optional). The camera
// tab's band draws with it first; the sway · spacing · settling cards of rc6 draw with the same part.
// Old frame: no core imported here (the words are given by the caller).

export type BandCol = { key: string; t0: string | null };
export type BandRow = { key: string; name: string };
export type BandCell = { state: string; fill: string; tip: string; v?: number | null };

/** The patterns the band offers (fill 'url(#…)'): unreadable (grey hatch) · several apart (purple dots). */
export const BAND_HATCH = 'url(#rb-hatch)', BAND_DOTS = 'url(#rb-dots)';

export function RollBand({ cols, rows, cell, title, aria, testid, cellTestid, onCell }: {
  cols: BandCol[]; rows: BandRow[]; cell: (row: BandRow, col: BandCol, i: number) => BandCell; title: string; aria: string;
  testid: string; cellTestid: string; onCell?: (row: BandRow, col: BandCol) => void;
}) {
  const W = Math.max(14, Math.min(32, Math.floor(640 / Math.max(1, cols.length)))), H = 16, L = 52, T = 16;
  const day = (c: BandCol) => (c.t0 ?? '').slice(5, 10).replace('-', '/');
  const ticks = cols.map((c, i) => (i === 0 || day(c) !== day(cols[i - 1]) ? { i, d: day(c) } : null)).filter((x): x is { i: number; d: string } => !!x);
  return (
    <div data-testid={testid} style={{ margin: '4px 0 10px' }}>
      <div className="small" style={{ fontWeight: 600 }}>{title}</div>
      <svg width={L + W * cols.length + 4} height={T + H * rows.length + 2} role="img" aria-label={aria}>
        <defs>
          <pattern id="rb-hatch" patternUnits="userSpaceOnUse" width={5} height={5} patternTransform="rotate(45)"><rect width={5} height={5} fill="rgba(154,160,166,0.15)" /><line x1={0} y1={0} x2={0} y2={5} stroke="rgba(154,160,166,0.7)" strokeWidth={1.5} /></pattern>
          <pattern id="rb-dots" patternUnits="userSpaceOnUse" width={5} height={5}><rect width={5} height={5} fill="rgba(124,58,237,0.55)" /><circle cx={2.5} cy={2.5} r={1.1} fill="rgba(255,255,255,0.85)" /></pattern>
        </defs>
        {ticks.map((k) => <g key={k.i}><line x1={L + k.i * W} x2={L + k.i * W} y1={T - 4} y2={T + H * rows.length} stroke="currentColor" strokeOpacity={0.35} /><text x={L + k.i * W + 2} y={T - 5} fontSize={10} fill="currentColor" opacity={0.7}>{k.d}</text></g>)}
        {rows.map((r, j) => (
          <g key={r.key} data-row={r.name}>
            <text x={0} y={T + j * H + 12} fontSize={11} fill="currentColor">{r.name}</text>
            {cols.map((c, i) => {
              const x = cell(r, c, i);
              return <rect key={c.key} x={L + i * W + 1} y={T + j * H + 1} width={W - 2} height={H - 2} rx={2} fill={x.fill} data-testid={cellTestid} data-state={x.state} data-v={x.v ?? ''}
                style={onCell ? { cursor: 'pointer' } : undefined} onClick={onCell ? () => onCell(r, c) : undefined}><title>{x.tip}</title></rect>;
            })}
          </g>))}
      </svg>
    </div>
  );
}
