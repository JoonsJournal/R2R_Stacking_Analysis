// 걸음 0 판 8 §4 (rc9): the overlapping factor waterfall — two stacked bars (now · assumed) on one scale. Pieces = the factors that
// took the margin (the answer's cause.factors) · width = its part in %p = 100 × µm ÷ L (L = the deciding line's design length —
// the same as the margin rate's 100 × (L − |shift|) ÷ L); what the factors shown do not cover = a grey '나머지' up to 100 − margin.
// L unknown → µm as they are (the head says µm). One colour per factor on both bars · the deciding factor orange.
import { t } from '../core/terms';

export type Fac = { key: string; um: number | null };
export type FacSide = { factors?: Fac[]; main?: string | null; lw?: string | null; len_um?: number | null; margin?: number | null };
export type Piece = { key: string; v: number; rest?: boolean };

const OR = '#fb923c', REST = 'rgba(127,127,127,0.35)';
const PAL = ['#60a5fa', '#a78bfa', '#34d399', '#f472b6', '#facc15', '#22d3ee', '#94a3b8'];
const nm = (k: string) => k.replace(/^f_/, '');

/** One bar's pieces: %p when L is known (+ '나머지' to 100 − margin) · else µm. Negative parts are left out (they give margin back). */
export function pieces(s: FacSide): { ps: Piece[]; unit: '%p' | 'µm'; total: number } {
  const L = s.len_um && s.len_um > 0 ? s.len_um : null;
  const ps: Piece[] = (s.factors ?? []).filter((f) => f.um != null && f.um > 0).map((f) => ({ key: f.key, v: L ? (100 * (f.um as number)) / L : (f.um as number) }));
  const sum = ps.reduce((a, p) => a + p.v, 0);
  if (L && s.margin != null) {
    const want = 100 - s.margin;
    if (want - sum > 0.05) ps.push({ key: 'rest', v: want - sum, rest: true });
    return { ps, unit: '%p', total: Math.max(want, sum) };
  }
  return { ps, unit: L ? '%p' : 'µm', total: sum };
}

/** A fixed colour per factor over both bars (the deciding one orange). */
export function colours(keys: string[], main: (string | null | undefined)[]): Map<string, string> {
  const m = new Map<string, string>(); let i = 0;
  for (const k of keys) if (!m.has(k)) m.set(k, main.includes(k) ? OR : k === 'rest' ? REST : PAL[i++ % PAL.length]);
  return m;
}

export function M1Factors({ now, after, width = 420 }: { now: FacSide; after: FacSide; width?: number }) {
  const a = pieces(now), b = pieces(after), unit = a.unit === '%p' && b.unit === '%p' ? '%p' : 'µm';
  const top = Math.max(1e-6, a.total, b.total), x0 = 40, w = width - x0 - 70, X = (v: number) => (v / top) * w;
  const col = colours([...a.ps, ...b.ps].map((p) => p.key), [now.main, after.main]);
  const row = (s: FacSide, p: ReturnType<typeof pieces>, y: number, label: string, which: string) => {
    let at = x0;
    return (
      <g key={which} data-testid={`whatif-m1bar-fac-${which}`} data-total={p.total.toFixed(1)}>
        <text x={x0 - 6} y={y + 14} fontSize={11} textAnchor="end" fill="currentColor">{label}</text>
        {p.ps.map((q) => { const x = at, ww = X(q.v); at += ww;
          const name = q.rest ? t('baro.wi.m1bar.facRest') : nm(q.key);
          return <g key={q.key}><rect x={x} y={y} width={Math.max(0.5, ww)} height={20} fill={col.get(q.key)} stroke="var(--surface-1, #fff)" strokeWidth={0.5}><title>{`${name} ${q.v.toFixed(1)} ${unit}`}</title></rect>
            {ww > 46 && <text x={x + 4} y={y + 14} fontSize={10} fill="#111">{`${name} ${q.v.toFixed(1)}`}</text>}</g>; })}
        <text x={at + 6} y={y + 14} fontSize={11} fill="currentColor">{`= ${p.total.toFixed(1)} ${unit}`}</text>
        <text x={x0} y={y + 32} fontSize={10} fill="currentColor" fillOpacity={0.7}>{t('baro.wi.m1bar.facMain', { main: s.main ? nm(s.main) : '—', lw: s.lw ?? '—' })}</text>
      </g>);
  };
  return (
    <div data-testid="whatif-m1bar-factors" data-unit={unit} style={{ width }}>
      <b>{t('baro.wi.m1bar.facHead', { unit })}</b>
      <svg width={width} height={96} role="img" aria-label={t('baro.wi.m1bar.facHead', { unit })}>
        {row(now, a, 4, t('baro.wi.m1bar.facNow'), 'now')}{row(after, b, 50, t('baro.wi.m1bar.facAfter'), 'after')}
      </svg>
    </div>
  );
}
