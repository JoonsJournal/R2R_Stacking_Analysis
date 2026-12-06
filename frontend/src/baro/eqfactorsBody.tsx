// 7단계 차례 2 걸음 6 (S7_차례2_걸음6_걸음0_설비요인 · 검토 S7-43 §3): 설비 × 요인 — every equipment's factor profile (rc8 설비
// 진단's — the equipment's mean − the overall mean of each factor's model-adjusted %p) in one grid: rows = equipment (설비
// 순위's order at first · 'similar together' — an order only), columns = factors in their margin-use order, the cell's colour
// two-sided (uses more = warm · less = cool · 0 = the paper), faded when its interval crosses 0 (said in the legend). A row
// picked is the window's; a right click is the equipment's quick menu.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useResult, type Question } from '../core/results';
import { DetailRows } from '../core/frame';
import { color, theme } from '../core/style/theme';
import { t } from '../core/terms';
import type { BodyProps, OptionDef } from '../core/windows/kind';
import type { Analysis } from './server';
import { Glyph } from './glyphs/Glyph';
import { GLYPH_KEYS } from '../lib/glyphs';

export type Profiles = { factors: { factor: string; name: string }[]; rows: string[]; rank: string[]; similar: string[];
  cells: Record<string, { diff_pp: number; ci_lo: number; ci_hi: number; n: number }> };
export const EQVIEW_PROFILES: Analysis = { url: (q) => { const e = Array.isArray(q.cond?.eqs) ? (q.cond!.eqs as string[]).join(',') : ''; return `/eqview/profiles${e ? `?${new URLSearchParams({ eqs: e })}` : ''}`; } };
export function profilesQuestion(root: string, target: string, eqs: string[]): Question {
  return { what: 'eqview.profiles', root, target, cond: eqs.length ? { eqs } : {} };
}
export const EQFACTORS_OPTIONS: OptionDef[] = [
  { key: 'order', term: 'baro.opt.eqfactors.order', scope: 'window', type: 'pick', toolsOne: true, initial: 'rank', calc: false, onTarget: 'keep', place: { tools: 5, menu: true },
    values: [{ id: 'rank', term: 'baro.opt.eqfactors.order.rank' }, { id: 'similar', term: 'baro.opt.eqfactors.order.similar' }] },
];
/** A cell's interval crosses 0 — not told apart from the whole (faded). */
export const crosses = (c: { ci_lo: number; ci_hi: number }) => c.ci_lo < 0 && c.ci_hi > 0;

export function EqfactorsBody({ resolved, win, opt, tip, menu, lead, view }: BodyProps) {
  const th = theme();
  const root = resolved.units[0]?.ref.root ?? '';
  const whole = resolved.units.every((u) => u.from.some((f) => f.kind === 'dataset'));
  const eqKey = whole ? '' : resolved.units.map((u) => u.ref.id).join(',');
  const q = useMemo(() => (root ? profilesQuestion(root, resolved.key, eqKey ? eqKey.split(',') : []) : null), [root, resolved.key, eqKey]);
  const r = useResult(win, q, 'sum');
  const d = (r.cell?.data ?? null) as Profiles | null;
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(900);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setW(Math.max(420, el.clientWidth - 24))); ro.observe(el); return () => ro.disconnect(); }, []);
  // (rc5 #3: the row pressed is the window's view — the detail pane's '선택 항목' reads it)
  const picked = (view.get('eqfactors.picked') as string | null | undefined) ?? null;
  const setPicked = (v: string | null) => view.set('eqfactors.picked', v);
  const col = (n: string) => color(n, th);
  const rows = d ? (opt.order === 'similar' ? d.similar : d.rank) : [];
  // (the colour's full strength at the 95th percentile of |diff| — one far cell would dim all the others; beyond it: full)
  const lim = useMemo(() => { const a = Object.values(d?.cells ?? {}).map((c) => Math.abs(c.diff_pp)).sort((x, y) => x - y); return Math.max(0.5, a.length ? a[Math.floor(0.95 * (a.length - 1))] : 0.5); }, [d]);
  const wash = (v: number, faded: boolean) => `color-mix(in srgb, var(--${v < 0 ? 'chart-neg' : 'chart-pos'}) ${Math.round(Math.min(1, Math.abs(v) / lim) * (faded ? 25 : 85))}%, transparent)`;
  const GL = 28; // (U-191 · 걸음 0 그림 문자 §4 뒤: a factor that is a shape index (f_tilt → tilt) gets its D glyph · 24 px over its column — the rest the name alone)
  const NAME = 70, HEAD = 96 + GL, RH = 14, cw = d && d.factors.length ? Math.max(28, Math.min(90, (w - NAME) / d.factors.length)) : 40;
  return (
    <div ref={box} className="small" data-testid="eqfactors-body" data-n={rows.length} data-order={opt.order === 'similar' ? 'similar' : 'rank'} style={{ position: 'absolute', inset: 0, overflow: 'auto', scrollbarGutter: 'stable' /* (검토 S7-88 §2-1: the bar's room always kept — the width measured never moves when a bar comes) */, padding: 10 }}>
      {!d ? <div className="muted">{t('baro.eqfactors.loading')}</div> : !rows.length ? <div data-testid="eqfactors-none">{t('baro.eqfactors.none')}</div> : (<>
        <div className="row" data-testid="eqfactors-legend" style={{ gap: 12, alignItems: 'center', marginBottom: 4, color: col('text-2') }}>
          <span>{t('baro.eqfactors.legend', { m: lim.toFixed(1) })}</span>
          <span style={{ display: 'inline-block', width: 120, height: 10, background: `linear-gradient(to right, var(--chart-neg), transparent, var(--chart-pos))` }} />
          <span>{t('baro.eqfactors.faded')}</span>
        </div>
        <svg width={NAME + cw * d.factors.length + 4} height={HEAD + rows.length * RH + 4} role="img" aria-label={t('baro.kind.eqfactors')}>
          {d.factors.map((f, j) => <text key={f.factor} x={NAME + j * cw + cw / 2} y={HEAD - 6 - GL} fontSize={11} fill={col('text-2')} transform={`rotate(-40 ${NAME + j * cw + cw / 2} ${HEAD - 6 - GL})`}>{f.name}</text>)}
          {d.factors.map((f, j) => { const k = f.factor.replace(/^f_/, ''); return GLYPH_KEYS.solid.includes(k) ? <g key={`g${f.factor}`} transform={`translate(${NAME + j * cw + cw / 2 - 12} ${HEAD - GL})`} data-testid="eqfactors-glyph" data-factor={f.factor}><Glyph set="solid" k={k} size={24} /></g> : null; })}
          {rows.map((e, i) => (
            <g key={e} data-testid="eqfactors-row" data-equip={e} data-picked={picked === e ? 1 : 0} style={{ cursor: 'pointer' }} onClick={() => { const off = picked === e; setPicked(off ? null : e); lead?.(off ? null : { root, kind: 'eq', id: e }); }}
              onContextMenu={(ev) => { ev.preventDefault(); tip(null, 0, 0); menu({ root, kind: 'eq', id: e }, ev.clientX, ev.clientY); }}>
              <text x={NAME - 6} y={HEAD + i * RH + RH - 3} fontSize={11} textAnchor="end" fontWeight={picked === e ? 700 : 400} fill={col('text-1')}>{e}</text>
              {d.factors.map((f, j) => { const c = d.cells[`${e}|${f.factor}`]; return c && (
                <rect key={f.factor} data-testid="eqfactors-cell" data-factor={f.factor} data-v={c.diff_pp} data-faded={crosses(c) ? 1 : 0}
                  x={NAME + j * cw + 1} y={HEAD + i * RH + 1} width={cw - 2} height={RH - 2} fill={wash(c.diff_pp, crosses(c))}
                  onMouseMove={(ev) => tip([`${e} · ${f.name}`, t('baro.eqfactors.tip', { v: `${c.diff_pp >= 0 ? '+' : ''}${c.diff_pp.toFixed(2)}`, lo: c.ci_lo.toFixed(2), hi: c.ci_hi.toFixed(2), n: c.n }), ...(crosses(c) ? [t('baro.eqfactors.faded')] : [])], ev.clientX, ev.clientY)}
                  onMouseLeave={() => tip(null, 0, 0)} />); })}
              {picked === e && <rect x={1} y={HEAD + i * RH} width={NAME + cw * d.factors.length} height={RH} fill="none" stroke={col('accent')} strokeWidth={1.5} />}
            </g>))}
        </svg>
      </>)}
    </div>
  );
}

/** rc5 #3 (S7_설비원인 §1 — 설비 × 요인의 세 탭): the same question as the body (the store answers once). */
function useProfiles(p: BodyProps): Profiles | null {
  const root = p.resolved.units[0]?.ref.root ?? '';
  const whole = p.resolved.units.every((u) => u.from.some((f) => f.kind === 'dataset'));
  const eqKey = whole ? '' : p.resolved.units.map((u) => u.ref.id).join(',');
  const q = useMemo(() => (root ? profilesQuestion(root, p.resolved.key, eqKey ? eqKey.split(',') : []) : null), [root, p.resolved.key, eqKey]);
  return (useResult(p.win, q, 'sum').cell?.data ?? null) as Profiles | null;
}
const pp = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}`;
/** '선택 항목': the pressed equipment's factors told apart from the whole (the interval off 0), the largest first · its place. */
export function EqfactorsPicked(p: BodyProps) {
  const d = useProfiles(p);
  const eq = (p.view.get('eqfactors.picked') as string | null | undefined) ?? null;
  if (!d) return null;
  if (!eq || !d.rows.includes(eq)) return <div className="t-body muted" style={{ padding: '0 12px' }} data-testid="eqfactors-picked" data-eq="">{t('baro.eqfactors.pickHint')}</div>;
  const cs = d.factors.map((f) => ({ f, c: d.cells[`${eq}|${f.factor}`] })).filter((x) => x.c);
  const apart = cs.filter((x) => !crosses(x.c)).sort((a, b) => Math.abs(b.c.diff_pp) - Math.abs(a.c.diff_pp));
  const at = d.rank.indexOf(eq);
  const rows: [string, string][] = [
    [t('baro.ed.eq'), eq],
    ...(at >= 0 ? [[t('baro.eqfactors.p.at'), `${at + 1} / ${d.rank.length}`] as [string, string]] : []),
    [t('baro.eqfactors.p.apart'), `${apart.length} / ${cs.length}`],
    ...apart.slice(0, 6).map((x) => [x.f.name, `${pp(x.c.diff_pp)} %p (${pp(x.c.ci_lo)} ~ ${pp(x.c.ci_hi)}) · bar ${x.c.n}`] as [string, string]),
  ];
  return <div data-testid="eqfactors-picked" data-eq={eq} data-apart={apart.length}><DetailRows rows={rows} /></div>;
}
/** '결과': per factor — how many equipment are told apart (worse · better); the rows and factors. */
export function EqfactorsResult(p: BodyProps) {
  const d = useProfiles(p);
  if (!d) return null;
  const rows: [string, string][] = d.factors.map((f) => {
    let lo = 0, hi = 0;
    for (const e of d.rows) { const c = d.cells[`${e}|${f.factor}`]; if (c && !crosses(c)) { if (c.diff_pp < 0) lo += 1; else hi += 1; } }
    return [f.name, t('baro.eqfactors.r.f', { lo, hi })] as [string, string];
  });
  rows.push([t('baro.relation.r.data'), t('baro.eqfactors.r.data', { e: d.rows.length, f: d.factors.length })]);
  return <div data-testid="eqfactors-result" data-rows={d.rows.length} data-f={d.factors.length}><DetailRows rows={rows} /></div>;
}
