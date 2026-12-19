// 걸음 0 판 8 §4 (rc9) · 검토 S8-20 G8-1 · G8-2: the overlapping factor waterfall — two stacked bars (now · assumed) on one scale.
// The factors that took margin stack from the left (%p = 100 × µm ÷ L, L = the deciding line's design length); a grey '나머지'
// fills up to what the margin says; the factors that gave margin back are hatched pieces from the end leftward ('상쇄') — so the
// bar's visible end = 100 − margin. A row whose factors cannot add up (the rest would be below −0.5 %p) is said, not stacked.
// L unknown → µm as they are. One colour per factor on both bars · the deciding factor orange · names = the factors' words (Lko).
import { t } from '../core/terms';
import { Lko } from '../lib/labels';

export type Fac = { key: string; um: number | null };
export type FacSide = { factors?: Fac[]; main?: string | null; lw?: string | null; len_um?: number | null; margin?: number | null };
export type Piece = { key: string; v: number; rest?: boolean; um?: number }; // (um: the factor's own µm — the words' number · rc10 #1 data-um)
export type Stack = { ps: Piece[]; off: Piece[]; unit: '%p' | 'µm'; total: number; span: number; bad: boolean; n: number };

const OR = '#fb923c', REST = 'rgba(127,127,127,0.35)';
const PAL = ['#60a5fa', '#a78bfa', '#34d399', '#f472b6', '#facc15', '#22d3ee', '#94a3b8'];
export const facName = (k: string) => (k === 'rest' ? t('baro.wi.m1bar.facRest') : Lko(k));

/** One bar: the taking factors (+ '나머지' up to 100 − margin) · the giving-back ones as offsets · total = the visible end. */
export function pieces(s: FacSide): Stack {
  const L = s.len_um && s.len_um > 0 ? s.len_um : null;
  const conv = (um: number) => (L ? (100 * um) / L : um);
  const fs = (s.factors ?? []).filter((f) => f.um != null && f.um !== 0);
  const ps: Piece[] = fs.filter((f) => (f.um as number) > 0).map((f) => ({ key: f.key, v: conv(f.um as number), um: f.um as number }));
  const off: Piece[] = fs.filter((f) => (f.um as number) < 0).map((f) => ({ key: f.key, v: conv(-(f.um as number)), um: f.um as number }));
  const P = ps.reduce((a, p) => a + p.v, 0), N = off.reduce((a, p) => a + p.v, 0);
  if (L && s.margin != null) {
    const want = 100 - s.margin, rest = want - (P - N);
    if (rest < -0.5) return { ps: [], off: [], unit: '%p', total: want, span: 0, bad: true, n: fs.length };
    if (rest > 0.05) ps.push({ key: 'rest', v: rest, rest: true });
    return { ps, off, unit: '%p', total: want, span: P + Math.max(0, rest), bad: false, n: fs.length };
  }
  return { ps, off, unit: L ? '%p' : 'µm', total: P - N, span: P, bad: false, n: fs.length };
}

/** A fixed colour per factor over both bars (the deciding one orange). */
export function colours(keys: string[], main: (string | null | undefined)[]): Map<string, string> {
  const m = new Map<string, string>(); let i = 0;
  for (const k of keys) if (!m.has(k)) m.set(k, main.includes(k) ? OR : k === 'rest' ? REST : PAL[i++ % PAL.length]);
  return m;
}

export function M1Factors({ now, after, width = 440 }: { now: FacSide; after: FacSide; width?: number }) {
  const a = pieces(now), b = pieces(after), unit = a.unit === '%p' && b.unit === '%p' ? '%p' : 'µm';
  const top = Math.max(1e-6, a.span, b.span), x0 = 40, w = width - x0 - 110, X = (v: number) => (v / top) * w;
  const col = colours([...a.ps, ...b.ps, ...a.off, ...b.off].map((p) => p.key), [now.main, after.main]);
  const row = (s: FacSide, p: Stack, y: number, label: string, which: string) => {
    if (p.bad) {
      return (
        <g key={which} data-testid={`whatif-m1bar-fac-${which}`} data-bad="1">
          <text x={x0 - 6} y={y + 14} fontSize={12} textAnchor="end" fill="currentColor">{label}</text>
          <text x={x0} y={y + 14} fontSize={12} fill="currentColor" fillOpacity={0.8}>{t('baro.wi.m1bar.facBad', { n: p.n })}</text>
        </g>);
    }
    let at = x0, back = x0 + X(p.span);
    const offN = p.off.reduce((m, q) => m + q.v, 0);
    return (
      <g key={which} data-testid={`whatif-m1bar-fac-${which}`} data-total={p.total.toFixed(1)} data-off={offN.toFixed(1)}>
        <text x={x0 - 6} y={y + 14} fontSize={12} textAnchor="end" fill="currentColor">{label}</text>
        {p.ps.map((q) => { const x = at, ww = X(q.v); at += ww;
          return <g key={q.key} data-testid="whatif-m1bar-fac-piece" data-key={q.key} data-um={q.um == null ? '' : q.um.toFixed(1)}><rect x={x} y={y} width={Math.max(0.5, ww)} height={20} fill={col.get(q.key)} stroke="var(--surface-1, #fff)" strokeWidth={0.5}><title>{`${facName(q.key)} ${q.v.toFixed(1)} ${unit}`}</title></rect>
            {ww > textW(`${facName(q.key)} ${q.v.toFixed(1)}`) + 8 && <text x={x + 4} y={y + 14} fontSize={12} fill="#111">{`${facName(q.key)} ${q.v.toFixed(1)}`}</text>}{/* (검토 S8-27b ②: 12 px — a name only where it fits) */}</g>; })}
        {p.off.map((q) => { const ww = X(q.v); back -= ww; // (giving back: hatched from the end leftward)
          return <rect key={`o${q.key}`} x={back} y={y} width={Math.max(0.5, ww)} height={20} fill="url(#m1fac-hatch)" stroke={col.get(q.key)} strokeWidth={1} data-testid="whatif-m1bar-fac-off" data-key={q.key} data-um={q.um == null ? '' : q.um.toFixed(1)}><title>{`${facName(q.key)} −${q.v.toFixed(1)} ${unit}`}</title></rect>; })}
        <text x={x0 + X(p.span) + 6} y={y + 14} fontSize={12} fill="currentColor">{offN > 0.05 ? t('baro.wi.m1bar.facEndOff', { v: p.total.toFixed(1), u: unit, o: offN.toFixed(1) }) : `= ${p.total.toFixed(1)} ${unit}`}</text>
        <text x={x0} y={y + 32} fontSize={12} fill="currentColor" fillOpacity={0.7}>{t('baro.wi.m1bar.facMain', { main: s.main ? facName(s.main) : '—', lw: s.lw ?? '—' })}</text>
      </g>);
  };
  return (
    <div data-testid="whatif-m1bar-factors" data-unit={unit} style={{ width }}>
      <b>{t('baro.wi.m1bar.facHead', { unit })}</b>
      <svg width={width} height={96} role="img" aria-label={t('baro.wi.m1bar.facHead', { unit })}>
        <defs><pattern id="m1fac-hatch" width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width={6} height={6} fill="var(--surface-1, #fff)" fillOpacity={0.6} /><line x1={0} y1={0} x2={0} y2={6} stroke="#555" strokeWidth={2} /></pattern></defs>
        {row(now, a, 4, t('baro.wi.m1bar.facNow'), 'now')}{row(after, b, 50, t('baro.wi.m1bar.facAfter'), 'after')}
      </svg>
    </div>
  );
}

/** About how wide a 12 px label is (Hangul ≈ 12 px · others ≈ 7 px) — a piece shows its name only when it fits. */
export const textW = (s: string) => [...s].reduce((w, ch) => w + (/[\u3131-\uD79D]/.test(ch) ? 12 : 7), 0);
