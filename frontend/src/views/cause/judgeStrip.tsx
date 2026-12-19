// rc10 #10 (U-187 · 원인 분석 '설비 대 롤' 판정표): per phenomenon its rolls' sizes as dots on one axis · the common (equipment)
// part as a line with its µm above it · the roll-to-roll spread (±) as a band — the table's own numbers (per_roll · share.common · share.spread).
export type Strip = { key: string; title: string; dots: { i: number; v: number }[]; common: number | null; spread: number | null; verdict: string };

/** One axis for all the phenomena: 0 to the largest |size| (or |common| + spread) — never empty. */
export function stripTop(ss: Strip[]): number {
  return ss.reduce((m, s) => s.dots.reduce((a, d) => Math.max(a, Math.abs(d.v)), Math.max(m, Math.abs(s.common ?? 0) + Math.abs(s.spread ?? 0))), 0) || 1;
}

export function strips(fams: { key: string; title: string; per_roll: (number | null)[]; share: { common?: number | null; spread?: number | null }; verdict: string }[]): Strip[] {
  return fams.filter((g) => g.per_roll.length).map((g) => ({ key: g.key, title: g.title, verdict: g.verdict, common: g.share.common ?? null, spread: g.share.spread ?? null,
    dots: g.per_roll.flatMap((v, i) => (v == null || !Number.isFinite(v) ? [] : [{ i, v: Math.abs(v) }])) }));
}

export function JudgeStrips({ fams, width = 680 }: { fams: Parameters<typeof strips>[0]; width?: number }) {
  const ss = strips(fams), top = stripTop(ss), x0 = 220, w = width - x0 - 150, X = (v: number) => x0 + (Math.abs(v) / top) * w, h = 36;
  if (!ss.length) return null;
  return (
    <svg width={width} height={ss.length * h + 44} data-testid="cause-judge-strips" data-top={top.toFixed(2)} style={{ display: 'block', margin: '4px 0' }}>
      {ss.map((s, k) => { const y = k * h + 16, c = s.common, sp = s.spread; // (y = the strip's top · the common's number sits above it — 검토 S8-27b ③)
        return (
          <g key={s.key} data-testid="cause-judge-strip" data-key={s.key} data-n={s.dots.length} data-common={c ?? ''} data-spread={sp ?? ''}>
            <text x={x0 - 6} y={y + 12} fontSize={12} textAnchor="end" fill="currentColor">{s.title}</text>
            <line x1={x0} x2={x0 + w} y1={y + 8} y2={y + 8} stroke="currentColor" strokeOpacity={0.15} />
            {c != null && sp != null && <rect x={X(Math.max(0, Math.abs(c) - Math.abs(sp)))} y={y + 2} width={Math.max(0.5, X(Math.abs(c) + Math.abs(sp)) - X(Math.max(0, Math.abs(c) - Math.abs(sp))))} height={12} fill="currentColor" fillOpacity={0.12} />}
            {c != null && <line x1={X(c)} x2={X(c)} y1={y} y2={y + 16} stroke="currentColor" strokeWidth={2} data-testid="cause-judge-common" />}
            {c != null && <text x={Math.min(x0 + w, Math.max(x0, X(c)))} y={y - 3} fontSize={12} textAnchor="middle" fill="currentColor" data-testid="cause-judge-common-num" data-v={Math.abs(c).toFixed(1)}>{`${Math.abs(c).toFixed(1)} µm`}</text>}
            {s.dots.map((d) => <circle key={d.i} cx={X(d.v)} cy={y + 8} r={3} fill="currentColor" fillOpacity={0.75} data-testid="cause-judge-dot" data-v={d.v} />)}
            <text x={x0 + w + 8} y={y + 12} fontSize={12} fill="currentColor">{s.verdict}</text>
          </g>);
      })}
      <text x={x0} y={ss.length * h + 24} fontSize={12} fill="currentColor" fillOpacity={0.6}>0</text>
      <text x={x0 + w} y={ss.length * h + 24} fontSize={12} fill="currentColor" fillOpacity={0.6} textAnchor="end">{top.toFixed(1)} µm</text>
      <text x={x0} y={ss.length * h + 40} fontSize={12} fill="currentColor" fillOpacity={0.6}>점 = 롤 · 굵은 금(위의 수) = 모든 롤에 공통 · 띠 = 롤마다 ±</text>
    </svg>);
}
