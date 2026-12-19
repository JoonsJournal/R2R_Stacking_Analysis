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
import { apartCounts, splitHalves } from './eqResultPics';
import { ciRows } from './headPics';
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
  ];
  const top = apart.slice(0, 6), g = ciRows(top.map((x) => ({ x, diff: x.c.diff_pp, lo: x.c.ci_lo, hi: x.c.ci_hi })), PF_X, PF_W);
  return <div data-testid="eqfactors-picked" data-eq={eq} data-apart={apart.length}><DetailRows rows={rows} />
    {top.length > 0 && <div data-testid="eqfactors-p-rows" data-m={g.m} data-x0={PF_X} data-w={PF_W} style={{ margin: '2px 12px 4px', display: 'grid', gridTemplateColumns: `minmax(0, max-content) ${PF_W + 2 * PF_X}px auto`, columnGap: 6, rowGap: 2, alignItems: 'center' }}>
      {g.rows.map(({ x, cx, x1, x2 }) => { const c = x.c, fill = c.diff_pp >= 0 ? 'var(--chart-pos)' : 'var(--chart-neg)', say = `${x.f.name} · ${t('baro.eqfactors.tip', { v: pp(c.diff_pp), lo: c.ci_lo.toFixed(2), hi: c.ci_hi.toFixed(2), n: c.n })}`;
        return [
          <span key={`n${x.f.factor}`} className="t-label" title={x.f.name} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.f.name}</span>,
          <svg key={`s${x.f.factor}`} width={PF_W + 2 * PF_X} height={14} data-testid="cmp-factor" data-factor={x.f.factor} data-v={c.diff_pp} data-lo={c.ci_lo} data-hi={c.ci_hi} data-n={c.n} style={{ display: 'block' }}>
            <title>{say}</title>
            <line x1={PF_X} x2={PF_X + PF_W} y1={7} y2={7} stroke="currentColor" strokeOpacity={0.15} />
            <line data-testid="cmp-factor-zero" x1={g.zero} x2={g.zero} y1={1} y2={13} stroke="currentColor" strokeOpacity={0.5} />
            <line data-testid="cmp-factor-ci" x1={x1} x2={x2} y1={7} y2={7} stroke={fill} strokeWidth={3} strokeLinecap="round" />
            <circle data-testid="cmp-factor-dot" cx={cx} cy={7} r={4} fill={fill} stroke="var(--surface-1)" strokeWidth={1} />
          </svg>,
          <span key={`v${x.f.factor}`} className="t-label" style={{ whiteSpace: 'nowrap' }}>{`${pp(c.diff_pp)} %p`}</span>]; })}
    </div>}
    {top.length > 0 && <div className="t-label muted" data-testid="eqfactors-p-read" style={{ margin: '0 12px 4px' }}>{t('baro.eqfactors.p.read')}</div>}</div>;
}
const PF_X = 6, PF_W = 100; // (rc10 #17: the factor rows' axis — one width · fits the narrow pane)
/** '결과' (rc10 #16 · 차례 27): per factor one split bar from a middle line — left = the equipment told apart below the whole,
 *  right = above (the interval off 0 — the words' count · one scale: the longest half = the largest count) · the counts at the
 *  two ends · the body's colours (chart-neg · chart-pos) · the name 12 px with its balloon · '읽는 법' one line · the data one line. */
const SPL_W = 80, SPL_H = SPL_W / 2;
export function EqfactorsResult(p: BodyProps) {
  const d = useProfiles(p);
  if (!d) return null;
  const ns = apartCounts(d.rows, d.factors, d.cells, (c) => !crosses(c)), hs = splitHalves(ns, SPL_H - 2);
  const rows: [string, string][] = [[t('baro.relation.r.data'), t('baro.eqfactors.r.data', { e: d.rows.length, f: d.factors.length })]];
  return (
    <div data-testid="eqfactors-result" data-rows={d.rows.length} data-f={d.factors.length}>
      <div style={{ margin: '4px 12px', display: 'grid', gridTemplateColumns: `minmax(0, max-content) 3ch ${SPL_W}px 3ch`, columnGap: 4, rowGap: 3, alignItems: 'center' }}>
        {d.factors.map((f, i) => [
          <span key={`n${f.factor}`} className="t-label" title={f.name} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>,
          <span key={`l${f.factor}`} className="t-label" style={{ textAlign: 'right', color: ns[i].lo ? undefined : 'var(--text-3)' }}>{ns[i].lo}</span>,
          <svg key={`s${f.factor}`} width={SPL_W} height={12} data-testid="eqfactors-r-split" data-factor={f.factor} data-lo={ns[i].lo} data-hi={ns[i].hi} style={{ display: 'block' }}>
            <title>{`${f.name} · ${t('baro.eqfactors.r.f', { lo: ns[i].lo, hi: ns[i].hi })}`}</title>
            {hs[i].lo > 0 && <rect data-testid="eqfactors-r-lo" x={SPL_H - hs[i].lo} y={1} width={hs[i].lo} height={10} fill="var(--chart-neg)" />}
            {hs[i].hi > 0 && <rect data-testid="eqfactors-r-hi" x={SPL_H} y={1} width={hs[i].hi} height={10} fill="var(--chart-pos)" />}
            <line x1={SPL_H} x2={SPL_H} y1={0} y2={12} stroke="var(--text-2)" strokeWidth={1} />
          </svg>,
          <span key={`h${f.factor}`} className="t-label" style={{ color: ns[i].hi ? undefined : 'var(--text-3)' }}>{ns[i].hi}</span>])}
      </div>
      <div className="t-label muted" data-testid="eqfactors-r-read" style={{ margin: '0 12px' }}>{t('baro.eqfactors.r.read')}</div>
      <DetailRows rows={rows} />
    </div>);
}
