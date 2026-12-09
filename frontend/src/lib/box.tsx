// 상자 · 능선 · 밀도 걸음 1 (S7_rc6_걸음0_상자_능선_밀도 §1): the box — a row per group on one shared axis. Given either the
// values themselves (the screen takes the quantiles) or the server's five numbers (`sum` — §5). Linear interpolation as
// numpy's default, so the screen and the server give the same numbers. By the count: n < 3 → the points and '표본 적음' ·
// 3 ≤ n < 10 → every point (a strip — no box, the middle line only) · n ≥ 10 → the box (25 ~ 75 %), the middle line,
// the whiskers (5 ~ 95 %) and up to 30 points outside (more: '밖 n' at the end). NG points red (red is for NG only).
// Rows under 20 px: the middle point only. Nothing random: a strip's points are spread by their order.

export type BoxOut = { v: number; id?: string; ng?: boolean };
export type BoxSum = { q05: number; q25: number; q50: number; q75: number; q95: number; n: number; out: BoxOut[]; outMore: number };
export type BoxRowIn = { key: string; label: string; values?: number[]; ng?: boolean[]; ids?: string[]; sum?: BoxSum; color?: string;
  /** A small square before the label — the row's state in another view's colour (검토 S7-150 §4: 설비 순위 [상자] lost 문제 · 보통 · 우수). */
  mark?: { color: string; word: string } };
export type BoxShape = { kind: 'few' | 'strip' | 'box'; n: number; sum: BoxSum | null; points: BoxOut[] };

export const OUT_MAX = 30;
export const READ_WORDS = '상자 = 가운데 절반 · 선 = 가운데 값 · 수염 = 5 ~ 95 %';

/** numpy's default ('linear'): the value at q (0 … 1) of the values sorted ascending. */
export function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return NaN;
  const h = (sorted.length - 1) * q, lo = Math.floor(h), hi = Math.ceil(h);
  return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
}

/** The five numbers of the values (finite only) and the points outside 5 ~ 95 % (at most OUT_MAX, the farthest first). */
export function summarize(values: number[], ng?: boolean[], ids?: string[]): BoxSum | null {
  const xs = values.map((v, i) => ({ v, i })).filter((x) => Number.isFinite(x.v));
  if (!xs.length) return null;
  const s = xs.map((x) => x.v).sort((a, b) => a - b);
  const q05 = quantile(s, 0.05), q25 = quantile(s, 0.25), q50 = quantile(s, 0.5), q75 = quantile(s, 0.75), q95 = quantile(s, 0.95);
  const far = xs.filter((x) => x.v < q05 || x.v > q95).map((x) => ({ v: x.v, ...(ids?.[x.i] != null ? { id: ids[x.i] } : {}), ...(ng?.[x.i] ? { ng: true } : {}) }))
    .sort((a, b) => Math.max(q05 - b.v, b.v - q95) - Math.max(q05 - a.v, a.v - q95));
  return { q05, q25, q50, q75, q95, n: s.length, out: far.slice(0, OUT_MAX), outMore: Math.max(0, far.length - OUT_MAX) };
}

/** What a row draws, by its count (§1 '수에 따라'). */
export function shapeOf(row: BoxRowIn): BoxShape {
  const vals = (row.values ?? []).map((v, i) => ({ v, id: row.ids?.[i], ng: row.ng?.[i] })).filter((x) => Number.isFinite(x.v));
  const n = row.sum?.n ?? vals.length;
  const sum = row.sum ?? summarize(row.values ?? [], row.ng, row.ids);
  const points = vals.map((x) => ({ v: x.v, ...(x.id != null ? { id: x.id } : {}), ...(x.ng ? { ng: true } : {}) }));
  if (n < 3) return { kind: 'few', n, sum, points };
  if (n < 10) return { kind: 'strip', n, sum, points };
  return { kind: 'box', n, sum, points: sum?.out ?? [] };
}

/** The shared axis: every whisker's end (a strip / few: its points) + 5 %. */
export function boxDomain(shapes: BoxShape[]): [number, number] {
  let lo = Infinity, hi = -Infinity;
  for (const s of shapes) {
    const vs = s.kind === 'box' && s.sum ? [s.sum.q05, s.sum.q95] : s.points.map((p) => p.v);
    for (const v of vs) { if (v < lo) lo = v; if (v > hi) hi = v; }
  }
  if (!Number.isFinite(lo)) return [0, 1];
  const pad = (hi - lo || Math.abs(hi) || 1) * 0.05;
  return [lo - pad, hi + pad];
}

/** A strip's points spread by their order inside the row (no randomness — the same picture every time). */
export const stripY = (k: number, n: number, h: number) => (n <= 1 ? h / 2 : 3 + ((k % 5) / 4) * Math.max(0, h - 6));

const NG = '#C62828';
/** A round step (1 · 2 · 5 × 10^k) near the given one. */
export function niceStep(raw: number): number {
  if (!(raw > 0) || !Number.isFinite(raw)) return 1;
  const p = 10 ** Math.floor(Math.log10(raw)), f = raw / p;
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p;
}

export function BoxRows({ rows, width, rowH = 22, labelW = 120, onRow, onPoint, testid = 'box-rows', domain }: {
  rows: BoxRowIn[]; width: number; rowH?: number; labelW?: number; testid?: string;
  /** The axis given (e.g. 5 ~ 95 % of all the values — 검토 S7-152 §3-1) — a whisker past it gets ◀ · ▶ at the edge. */ domain?: [number, number];
  onRow?: (key: string) => void; onPoint?: (id: string) => void;
}) {
  const shapes = rows.map(shapeOf), [lo, hi] = domain && domain[1] > domain[0] ? domain : boxDomain(shapes);
  const W = Math.max(40, width - labelW - 48), X = (v: number) => labelW + 12 + ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo || 1)) * W;
  const inside = (v: number) => v >= lo && v <= hi;
  const small = rowH < 20, AX = 18; // (the value axis on top — round ticks)
  const step = niceStep((hi - lo) / 6), ticks: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) ticks.push(Math.round(v / step) * step);
  return (
    <svg width={width} height={AX + rows.length * rowH + 4} data-testid={testid} data-lo={lo} data-hi={hi} role="img" aria-label={READ_WORDS}>
      {ticks.map((v) => <g key={v} data-testid="box-tick"><line x1={X(v)} x2={X(v)} y1={AX - 4} y2={AX + rows.length * rowH} stroke="currentColor" strokeOpacity={0.12} />
        <text x={X(v)} y={AX - 6} fontSize={10} textAnchor="middle">{+v.toFixed(6)}</text></g>)}
      {rows.map((r, i) => {
        const s = shapes[i], y0 = AX + i * rowH, mid = y0 + rowH / 2, sm = s.sum;
        const left = s.points.filter((p) => p.v < lo).length, right = s.points.filter((p) => p.v > hi).length; // (past the axis: ◀ ▶ and their count — §1)
        const wl = !!sm && sm.q05 < lo, wr = !!sm && sm.q95 > hi; // (a whisker past a given axis: the mark, no count — 검토 S7-152 §3-1)
        const tip = sm ? `${r.label}${r.mark ? ` · ${r.mark.word}` : ''} · n ${s.n} · 가운데 ${sm.q50.toFixed(2)} · 25 ~ 75: ${sm.q25.toFixed(2)} ~ ${sm.q75.toFixed(2)} · 5 ~ 95: ${sm.q05.toFixed(2)} ~ ${sm.q95.toFixed(2)} · 밖 ${sm.out.length + sm.outMore}(NG ${sm.out.filter((o) => o.ng).length}) — ${READ_WORDS}` : `${r.label} · n ${s.n}`;
        const col = r.color ?? 'currentColor';
        return (
          <g key={r.key} data-testid="box-row" data-key={r.key} data-mark={r.mark?.word} data-kind={small ? 'small' : s.kind} data-n={s.n} data-nav-skip="" style={{ cursor: onRow ? 'pointer' : undefined }} onClick={() => onRow?.(r.key)}>
            <title>{tip}</title>
            {r.mark && <rect data-testid="box-mark" x={2} y={mid - 4} width={8} height={8} rx={2} fill={r.mark.color} />}
            <text x={labelW - 6} y={mid + 4} fontSize={11} textAnchor="end">{r.label}</text>
            {small ? (sm && <circle cx={X(sm.q50)} cy={mid} r={2.5} fill={col} />)
              : s.kind === 'box' && sm ? <>
                <line x1={X(sm.q05)} x2={X(sm.q95)} y1={mid} y2={mid} stroke={col} strokeOpacity={0.7} />
                <rect x={X(sm.q25)} y={mid - 4} width={Math.max(1, X(sm.q75) - X(sm.q25))} height={8} fill={col} fillOpacity={0.25} stroke={col} />
                <line x1={X(sm.q50)} x2={X(sm.q50)} y1={mid - 5} y2={mid + 5} stroke={col} strokeWidth={2.5} />
                {s.points.filter((p) => inside(p.v)).map((p, k) => <circle key={k} cx={X(p.v)} cy={mid} r={2} fill={p.ng ? NG : 'none'} stroke={p.ng ? NG : col} data-nav-skip=""
                  onClick={(e) => { if (p.id && onPoint) { e.stopPropagation(); onPoint(p.id); } }} />)}
                {(left > 0 || wl) && <text x={labelW + 1} y={mid + 4} fontSize={9} data-testid="box-past">{`◀${left || ''}`}</text>}
                {(right > 0 || wr || sm.outMore > 0) && <text x={labelW + 12 + W + 3} y={mid + 4} fontSize={9} data-testid="box-past">{`${right || wr ? `${right || ''}▶` : ''}${sm.outMore ? ` 밖 ${sm.outMore}` : ''}`}</text>}
              </> : <>
                {s.points.map((p, k) => <circle key={k} cx={X(p.v)} cy={y0 + stripY(k, s.points.length, rowH)} r={2.2} fill={p.ng ? NG : col} fillOpacity={p.ng ? 1 : 0.7} data-nav-skip=""
                  onClick={(e) => { if (p.id && onPoint) { e.stopPropagation(); onPoint(p.id); } }} />)}
                {s.kind === 'strip' && sm && <line x1={X(sm.q50)} x2={X(sm.q50)} y1={mid - 5} y2={mid + 5} stroke={col} strokeWidth={2.5} />}
                {s.kind === 'few' && <text x={labelW + W + 4} y={mid + 4} fontSize={10}>표본 적음</text>}
              </>}
          </g>);
      })}
    </svg>);
}
