// 7단계 차례 6 (S7_차례6_걸음0_관계보기 · PRECHECK_7 K · U-131 · 검토 S7-47 §2 — rc4 = 셈 · 길 + 한눈표): 관계 보기의 한눈표 —
// one index Y (the option) against every parameter, over the target's rolls (backend eqview/relation — nothing reckoned
// here): each row a parameter, three views side by side (전체 · 같은 설비 × 모델 안 · 층 수 맞춤), each with its state, ρ and
// interval and 'n · 유효 약 n_eff · 칸 G'; rows grouped by the whole view's state (강 → 약 → 없음 → 판단 불가), the largest |ρ|
// first. What cannot be judged is hatched with what is missing (never a colour alone — rule 144). The head always says
// '함께 나온다 ≠ 때문이다' and '층 수가 섞였을 수 있음'. The points' drawings are rc5.
import { Fragment, useEffect, useMemo } from 'react';
import { DetailRows } from '../core/frame';
import { relBar } from './relPick';
import { RelationPoints } from './relationPoints';
import { bandColor, StateBar, type BandPart } from './stateBand';
import { useWindowHandlers } from '../core/app/handlers';
import { runXlsx } from './exportJob';
import { useResult, type Question } from '../core/results';
import { color, theme } from '../core/style/theme';
import { t } from '../core/terms';
import type { BodyProps, OptionDef } from '../core/windows/kind';
import { fmt } from '../lib/format';
import { plateOn } from '../lib/cardPlate';
import type { Analysis } from './server';

export type RelView = { state: 'strong' | 'weak' | 'none' | 'cannot' | 'part'; rho: number | null; lo: number | null; hi: number | null; n: number; n_eff: number | null; units?: number;
  q: number | null; why: string | null; dir: 'together' | 'against' | null; how?: string; bands?: [number, number][] };
export type RelRow = { x: string; kind: 'num' | 'flag'; n: number; cells: number; views: Record<'all' | 'within' | 'layers', RelView>; layers_rho: number | null;
  note: 'opposite' | 'between_cells' | 'layers_mixed' | null; flag?: { with: number; without: number }; part?: boolean };
export type Relation = { y: string; rows: RelRow[]; xs: { key: string; name: string; kind: string }[]; ys: { key: string; name: string }[]; y_layers_rho: number | null;
  n_points: number; n_cells: number; cells_big: number };

export const REL_Y = ['final_margin', 'le_c', 'le_b', 'tilt_x_um_per_layer', 'tilt_y_um_per_layer', 'bow_um', 's_shape_um', 'twist_um_per_100', 'zigzag_um_per_100',
  'scale_profile_um', 'scale_drift_um_per_100', 'envelope_rms_um', 'residual_rms_um', 'parity_offset_error_um', 'n_events'];
const yTerm = (k: string) => (k === 'final_margin' || k === 'le_c' || k === 'le_b' ? `baro.relation.y.${k}` : `baro.eqlevels.idx.${k}`);
export const RELATION_OPTIONS: OptionDef[] = [
  { key: 'y', term: 'baro.opt.relation.y', scope: 'window', type: 'pick', initial: 'final_margin', calc: true, onTarget: 'keep', place: { detail: true, menu: true }, // (the detail pane · the menu — the tool row stays ≤ 10 kinds over it)
    values: REL_Y.map((id) => ({ id, term: yTerm(id) })) },
];
const enc = (o: Record<string, string>) => new URLSearchParams(Object.entries(o).filter(([, v]) => v)).toString();
export const EQVIEW_RELATION: Analysis = { url: (q) => `/eqview/relation?${enc({ y: String(q.cond?.y ?? 'final_margin'), eqs: Array.isArray(q.cond?.eqs) ? (q.cond!.eqs as string[]).join(',') : '' })}` };
export function relationQuestion(root: string, target: string, eqs: string[], y: string): Question {
  return { what: 'eqview.relation', root, target, cond: { y, ...(eqs.length ? { eqs } : {}) } };
}

const ORDER = { strong: 0, weak: 1, none: 2, cannot: 3, part: 4 } as const;

/** 12/15 S8-6 §4 · S8-6a §3 (걸음 6 — rc8): a cell's picture — −1 … +1 · the 0 line · the point = ρ · the whisker = lo ~ hi. The
 *  state by its SHAPE, one colour: strong = a filled point · weak = a hollow point · none = a small point (its whisker narrow about
 *  0) · cannot = the interval as a hatched bar with the 0.6 width (the rule's threshold) faint on the axis — why it cannot be said ·
 *  part = a faint point, no whisker. The three columns share the scale, their 0 lines one above the other. */
const REL_FIG_W = 150, REL_WIDE = 0.6;
export function RelFig({ v, ink, faint, hatchId }: { v: RelView; ink: string; faint: string; hatchId: string }) {
  const W = REL_FIG_W, H = 16, P = 6, x = (r: number) => P + ((Math.max(-1, Math.min(1, r)) + 1) / 2) * (W - 2 * P), y = H / 2;
  const has = v.lo != null && v.hi != null && v.state !== 'part';
  const mid = v.rho ?? (has ? (v.lo! + v.hi!) / 2 : null);
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} data-testid="relation-fig" data-state={v.state} role="img" aria-label={`ρ ${v.rho == null ? '—' : fmt(v.rho, 2)}`} style={{ display: 'block' }}>
      <line x1={P} x2={W - P} y1={y} y2={y} stroke={faint} strokeWidth={1} />
      <line x1={x(0)} x2={x(0)} y1={1} y2={H - 1} stroke={faint} strokeWidth={1} />
      {v.state === 'cannot' && mid != null && <rect data-testid="relation-fig-wide" x={x(mid - REL_WIDE / 2)} width={x(mid + REL_WIDE / 2) - x(mid - REL_WIDE / 2)} y={y - 6} height={12} fill={faint} opacity={0.35} />}
      {v.state === 'cannot' && !has && <rect data-testid="relation-fig-whisker" data-open="" x={x(-1)} width={x(1) - x(-1)} y={y - 3} height={6} fill={`url(#${hatchId})`} stroke={ink} strokeWidth={0.8} opacity={0.7} />}{/* (no interval at all — anything possible) */}
      {has && (v.state === 'cannot'
        ? <rect data-testid="relation-fig-whisker" x={x(v.lo!)} width={Math.max(1, x(v.hi!) - x(v.lo!))} y={y - 3} height={6} fill={`url(#${hatchId})`} stroke={ink} strokeWidth={0.8} />
        : <g data-testid="relation-fig-whisker"><line x1={x(v.lo!)} x2={x(v.hi!)} y1={y} y2={y} stroke={ink} strokeWidth={1.6} /><line x1={x(v.lo!)} x2={x(v.lo!)} y1={y - 3} y2={y + 3} stroke={ink} /><line x1={x(v.hi!)} x2={x(v.hi!)} y1={y - 3} y2={y + 3} stroke={ink} /></g>)}
      {v.rho != null && v.state !== 'cannot' && (v.state === 'strong' ? <circle data-testid="relation-fig-point" cx={x(v.rho)} cy={y} r={4} fill={ink} />
        : v.state === 'weak' ? <circle data-testid="relation-fig-point" cx={x(v.rho)} cy={y} r={3.6} fill="var(--surface-1)" stroke={ink} strokeWidth={1.6} />
          : <circle data-testid="relation-fig-point" cx={x(v.rho)} cy={y} r={v.state === 'part' ? 3 : 2.4} fill={ink} opacity={v.state === 'part' ? 0.45 : 1} />)}
    </svg>);
}
/** The rows in the table's order: by the whole view's state, then the larger |ρ| — the margin's own parts (S7-51 §3-1) last (pure). */
export function relOrder(rows: RelRow[]): RelRow[] {
  return [...rows].sort((a, b) => Number(!!a.part) - Number(!!b.part) || ORDER[a.views.all.state] - ORDER[b.views.all.state] || Math.abs(b.views.all.rho ?? 0) - Math.abs(a.views.all.rho ?? 0));
}
/** What a view that cannot be judged lacks, in words (the server's code → the term). */
export function whyWords(v: RelView): string {
  const w = v.why ?? '';
  const [k, a] = w.split(':');
  if (k === 'points') return t('baro.relation.why.points', { a: a.split('/')[0] });
  if (k === 'cells') { const [x, y] = a.split('/'); return t('baro.relation.why.cells', { a: x, b: y }); }
  if (k === 'flag') { const [x, y] = a.split('/'); return t('baro.relation.why.flag', { a: x, b: y }); }
  if (k) return t(`baro.relation.why.${k}`);
  return (v.hi ?? 0) - (v.lo ?? 0) > 0.6 ? t('baro.relation.why.wide') : t('baro.relation.why.draws');
}

/** rc5 #3: the row pressed is the window's view — kept with the Y and target it was pressed under (another: none). */
type RelPick = { x: string; y: string; key: string };
const pickOf = (p: Pick<BodyProps, 'view' | 'resolved'>, y: string): string | null => {
  const v = p.view.get('relation.px') as RelPick | null | undefined;
  return v && v.y === y && v.key === p.resolved.key ? v.x : null;
};
const yOf = (opt: BodyProps['opt']) => (REL_Y.includes(String(opt.y)) ? String(opt.y) : 'final_margin');

export function RelationBody({ resolved, win, opt, report, say, view }: BodyProps) {
  const th = theme();
  const col = (n: string) => color(n, th);
  const root = resolved.units[0]?.ref.root ?? '';
  const whole = resolved.units.every((u) => u.from.some((f) => f.kind === 'dataset'));
  const eqKey = whole ? '' : [...new Set(resolved.units.map((u) => u.ref.id.split('|')[0]))].join(',');
  const y = REL_Y.includes(String(opt.y)) ? String(opt.y) : 'final_margin';
  const q = useMemo(() => (root ? relationQuestion(root, resolved.key, eqKey ? eqKey.split(',') : [], y) : null), [root, resolved.key, eqKey, y]);
  const r = useResult(win, q, 'sum');
  const d = (r.cell?.data ?? null) as Relation | null;
  const rows = useMemo(() => (d ? relOrder(d.rows) : []), [d]);
  // (차례 8 걸음 3: the ribbon's 'Excel 로' — the same answer as a file, the table's order and words · on once the table is here)
  const xurl = `/api/eqview/relation.xlsx?${enc({ y, eqs: eqKey, dataset: root })}`;
  useWindowHandlers(win, { 'export.xlsx': () => { void runXlsx(xurl, `relation_${y}.xlsx`, (s) => say?.(s)).catch((e) => say?.(String(e instanceof Error ? e.message : e))); } }, (id) => id !== 'export.xlsx' || !!d);
  // (차례 6 걸음 3: the row pressed — its points' drawing above the table · rc5 #3: kept in the view, the detail pane reads it)
  const px = pickOf({ view, resolved }, y);
  const setPx = (f: string | null | ((p: string | null) => string | null)) => { const x = typeof f === 'function' ? f(px) : f; view.set('relation.px', x ? { x, y, key: resolved.key } : null); };
  useEffect(() => { report?.({ line: d ? t('baro.relation.line', { n: d.n_points, g: d.n_cells }) : null }); }, [d?.n_points, d?.n_cells, resolved.key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return <div className="small muted" data-testid="relation-body" style={{ padding: 12 }}>{t('baro.relation.loading')}</div>;
  const name = (k: string) => d.xs.find((x) => x.key === k)?.name ?? k;
  const hatch = `repeating-linear-gradient(45deg, color-mix(in srgb, ${col('stroke-3')} 40%, transparent) 0 2px, transparent 2px 8px)`;
  const tone: Record<RelView['state'], string> = { strong: col('text-1'), weak: col('text-1'), none: col('text-3'), cannot: col('text-3'), part: col('text-3') };
  const mixedY = d.y_layers_rho != null && Math.abs(d.y_layers_rho) >= 0.3;
  const fig = plateOn('relfig'); // (S8-6 §4: the cells as pictures — off: the words as rc7)
  const figCell = (v: RelView, key: string) => (
    <td key={key} data-testid="relation-cell" data-view={key} data-state={v.state} data-fig="" title={viewWords(v) + (v.q != null ? ` · q ${fmt(v.q, 3)}` : '') + (v.bands ? ` · ${t('baro.relation.bands', { b: v.bands.map(([a, b]) => `${a}~${b}`).join(' · ') })}` : '')}
      style={{ padding: '3px 8px', verticalAlign: 'top', minWidth: REL_FIG_W + 16 }}>
      <div style={{ color: tone[v.state], fontWeight: v.state === 'strong' ? 700 : 400 }}>{t(`baro.relation.state.${v.state}`)}{v.dir ? ` · ${t(`baro.relation.dir.${v.dir}`)}` : ''}</div>
      <RelFig v={v} ink={col('text-1')} faint={col('text-3')} hatchId="relfig-hatch" />
      {v.state === 'cannot' && <div style={{ color: col('text-3') }}>{whyWords(v)}</div>}
    </td>);
  const cell = (v: RelView, key: string) => fig ? figCell(v, key) : (
    <td key={key} data-testid="relation-cell" data-view={key} data-state={v.state} style={{ padding: '3px 8px', verticalAlign: 'top', background: v.state === 'cannot' ? hatch : undefined, minWidth: 170 }}>
      <div style={{ color: tone[v.state], fontWeight: v.state === 'strong' ? 700 : 400 }}>{t(`baro.relation.state.${v.state}`)}{v.dir ? ` · ${t(`baro.relation.dir.${v.dir}`)}` : ''}</div>
      {v.rho != null && <div style={{ color: col('text-2') }}>ρ {fmt(v.rho, 2)}{v.lo != null && v.hi != null && v.state !== 'part' ? ` (${fmt(v.lo, 2)} ~ ${fmt(v.hi, 2)})` : ''}{v.q != null ? ` · q ${fmt(v.q, 3)}` : ''}</div>}
      {v.state === 'cannot' && <div style={{ color: col('text-3') }}>{whyWords(v)}</div>}
      <div style={{ color: col('text-3') }}>{t('baro.relation.n', { n: v.n, e: v.n_eff != null ? Math.round(v.n_eff) : '–', g: v.units ?? '–' })}{v.how === 'block' ? t('baro.relation.block') : ''}</div>
      {v.bands && <div style={{ color: col('text-3') }}>{t('baro.relation.bands', { b: v.bands.map(([a, b]) => `${a}~${b}`).join(' · ') })}</div>}
    </td>);
  return (
    <div className="small" data-testid="relation-body" data-n={rows.length} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 10 }}>
      <div data-testid="relation-head" style={{ color: col('text-2') }}>{t('baro.relation.head', { y: t(yTerm(y)), n: d.n_points, g: d.n_cells, a: d.cells_big })}</div>
      <div style={{ color: col('text-2') }}><b>{t('baro.relation.notCause')}</b> · <span data-testid="relation-layers-word" style={{ fontWeight: mixedY ? 700 : 400 }}>{t('baro.relation.layersMixed')}{d.y_layers_rho != null ? ` (${t(yTerm(y))} ~ 층 수 ρ ${fmt(d.y_layers_rho, 2)})` : ''}</span></div>
      <StateBar parts={relParts(relCounts(d.rows))} testid="relation-head-bar" />{/* (rc10 #21 · U-187: the states' counts as the detail pane's bar — the same part, the same lengths) */}
      {px && <RelationPoints win={win} root={root} target={resolved.key} eqs={eqKey ? eqKey.split(',') : []} y={y} x={px} xName={name(px)} yName={t(yTerm(y))} onClose={() => setPx(null)} />}
      {fig && <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden><defs><pattern id="relfig-hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="4" stroke={col('text-2')} strokeWidth="1.4" /></pattern></defs></svg>}
      <table style={{ borderCollapse: 'collapse', marginTop: 6 }} data-testid="relation-table"><thead><tr style={{ color: col('text-2') }}>
        <th style={{ textAlign: 'left', padding: '2px 8px' }}>{t('baro.relation.col.x')}</th><th style={{ textAlign: 'left', padding: '2px 8px' }}>{t('baro.relation.view.all')}</th>
        <th style={{ textAlign: 'left', padding: '2px 8px' }}>{t('baro.relation.view.within')}</th><th style={{ textAlign: 'left', padding: '2px 8px' }}>{t('baro.relation.view.layers')}</th>
        <th style={{ textAlign: 'left', padding: '2px 8px' }}>{t('baro.relation.col.layers')}</th></tr>
        {fig && <tr data-testid="relation-fig-axis" style={{ color: col('text-3') }}><th />{['all', 'within', 'layers'].map((k) => <th key={k} style={{ padding: '0 8px', fontWeight: 400 }}>
          <div style={{ position: 'relative', width: REL_FIG_W, height: 14 }}>{[-1, 0, 1].map((r) => <span key={r} style={{ position: 'absolute', left: 6 + ((r + 1) / 2) * (REL_FIG_W - 12), transform: 'translateX(-50%)', fontSize: 12 }}>{r > 0 ? '+1' : r < 0 ? '−1' : '0'}</span>)}</div></th>)}<th /></tr>}
        </thead><tbody>
        {rows.map((row, i) => (<Fragment key={row.x}>
          {row.part && !rows[i - 1]?.part && <tr key={`${row.x}-head`} data-testid="relation-parts-head"><td colSpan={5} style={{ padding: '8px 8px 2px', color: col('text-2'), fontWeight: 700 }}>{t('baro.relation.partsHead', { y: t(yTerm(y)) })}</td></tr>}
          <tr key={row.x} data-testid="relation-row" data-x={row.x} data-state={row.views.all.state} data-picked={px === row.x ? 1 : 0} onClick={() => setPx((p) => (p === row.x ? null : row.x))}
            style={{ borderTop: `1px solid ${col('stroke-1')}`, cursor: 'pointer', background: px === row.x ? col('surface-2') : undefined }}>
            <td style={{ padding: '3px 8px', verticalAlign: 'top', whiteSpace: 'nowrap' }}><b>{name(row.x)}</b>
              {row.note && <div data-testid="relation-note" style={{ color: col('text-2') }}>{t(`baro.relation.note.${row.note}`)}</div>}
              {row.flag && <div style={{ color: col('text-3') }}>{t('baro.relation.flag', { a: row.flag.with, b: row.flag.without })}</div>}</td>
            {cell(row.views.all, 'all')}{cell(row.views.within, 'within')}{cell(row.views.layers, 'layers')}
            <td style={{ padding: '3px 8px', verticalAlign: 'top', color: row.layers_rho != null && Math.abs(row.layers_rho) >= 0.3 ? col('text-1') : col('text-3') }}>{row.layers_rho == null ? '—' : `ρ ${fmt(row.layers_rho, 2)}`}</td>
          </tr></Fragment>))}
      </tbody></table>
      <div style={{ marginTop: 8, color: col('text-3') }} data-testid="relation-legend">{t('baro.relation.legend')}</div>
    </div>
  );
}

/** rc5 #3 (S7_설비원인 §1 — 관계 보기의 세 탭): the same question as the body (the store answers once). */
function useRel(p: BodyProps) {
  const root = p.resolved.units[0]?.ref.root ?? '';
  const whole = p.resolved.units.every((u) => u.from.some((f) => f.kind === 'dataset'));
  const eqKey = whole ? '' : [...new Set(p.resolved.units.map((u) => u.ref.id.split('|')[0]))].join(',');
  const y = yOf(p.opt);
  const q = useMemo(() => (root ? relationQuestion(root, p.resolved.key, eqKey ? eqKey.split(',') : [], y) : null), [root, p.resolved.key, eqKey, y]);
  return { d: (useResult(p.win, q, 'sum').cell?.data ?? null) as Relation | null, y };
}
const viewWords = (v: RelView) => [t(`baro.relation.state.${v.state}`) + (v.dir ? ` · ${t(`baro.relation.dir.${v.dir}`)}` : ''),
  v.rho != null ? `ρ ${fmt(v.rho, 2)}${v.lo != null && v.hi != null && v.state !== 'part' ? ` (${fmt(v.lo, 2)} ~ ${fmt(v.hi, 2)})` : ''}` : '',
  v.state === 'cannot' ? whyWords(v) : '', t('baro.relation.n', { n: v.n, e: v.n_eff != null ? Math.round(v.n_eff) : '–', g: v.units ?? '–' })].filter(Boolean).join(' · ');
/** '선택 항목': the pressed row — its three views in words · its ρ with the layers · its note. */
export function RelationPicked(p: BodyProps) {
  const { d, y } = useRel(p);
  if (!d) return null;
  const x = pickOf(p, y), row = x ? d.rows.find((r) => r.x === x) : null;
  if (!row) return <div className="t-body muted" style={{ padding: '0 12px' }} data-testid="relation-picked" data-x="">{t('baro.relation.pickHint')}</div>;
  const rows: [string, string][] = [
    [t('baro.relation.col.x'), d.xs.find((v) => v.key === row.x)?.name ?? row.x],
    [t('baro.relation.p.y'), t(yTerm(y))],
    [t('baro.relation.col.layers'), row.layers_rho == null ? '—' : `ρ ${fmt(row.layers_rho, 2)}`],
    ...(row.note ? [[t('baro.relation.p.note'), t(`baro.relation.note.${row.note}`)] as [string, string]] : []),
    ...(row.flag ? [[t('baro.relation.p.flag'), t('baro.relation.flag', { a: row.flag.with, b: row.flag.without })] as [string, string]] : []),
  ];
  return <div data-testid="relation-picked" data-x={row.x}><DetailRows rows={rows.slice(0, 2)} /><RelViews row={row} /><DetailRows rows={rows.slice(2)} /></div>;
}
/** rc10 N3 (U-187): the three views' 'state · ρ (lo ~ hi) · n' words as interval bars on one −1 ~ 1 axis (0 tick · colour = the
 *  band's state colour · ρ beside · the words with n in the balloon) · one '읽는 법' line. */
const REL_W = 200;
function RelViews({ row }: { row: RelRow }) {
  const views = (['all', 'within', 'layers'] as const).map((k) => ({ k, v: row.views[k], g: relBar(row.views[k], 6, REL_W - 12) }));
  return (
    <div data-testid="relation-picked-views" data-w={REL_W} style={{ padding: '2px 12px' }} className="t-body">
      {views.map(({ k, v, g }) => { const col = v.state === 'part' ? bandColor('band-none') : bandColor(REL_BAND[v.state as keyof typeof REL_BAND]);
        return <div key={k} data-testid="relation-picked-view" data-view={k} data-state={v.state} data-rho={v.rho ?? ''} data-lo={v.lo ?? ''} data-hi={v.hi ?? ''} data-c={col}
          style={{ marginBottom: 2 }} title={viewWords(v)}>
          <div><b>{t(`baro.relation.view.${k}`)}</b> — {t(`baro.relation.state.${v.state}`)}{v.rho != null ? ` · ρ ${fmt(v.rho, 2)}` : ''}{v.state === 'cannot' ? ` · ${whyWords(v)}` : ''}</div>
          <svg width={REL_W} height={16} style={{ display: 'block' }} role="img" aria-label={viewWords(v)}><title>{viewWords(v)}</title>
            <line x1={6} x2={REL_W - 6} y1={8} y2={8} stroke="currentColor" strokeOpacity={0.15} />
            <line data-testid="relation-picked-zero" x1={g.zero} x2={g.zero} y1={2} y2={14} stroke="currentColor" strokeOpacity={0.6} />
            {g.x1 != null && g.x2 != null && <line data-testid="relation-picked-ci" x1={g.x1} x2={g.x2} y1={8} y2={8} stroke={col} strokeWidth={3} strokeLinecap="round" />}
            {g.cx != null && <circle data-testid="relation-picked-dot" cx={g.cx} cy={8} r={4.5} fill={col} stroke="var(--text-1)" strokeWidth={1} />}</svg></div>; })}
      <div className="muted" style={{ width: REL_W, display: 'flex', justifyContent: 'space-between', padding: '0 2px', boxSizing: 'border-box' }} data-testid="relation-picked-axis"><span>−1</span><span>0</span><span>1</span></div>
      <div className="muted" data-testid="relation-picked-read">{t('baro.relation.p.read')}</div>
    </div>);
}
/** '결과': the parameters by the whole view's state · the points and cells · the words that always go with it. rc10 #4 (U-187):
 *  the counts as one stacked state bar (the frame band's colours) and a line per parameter marked with its state (`data-band`) —
 *  the frame's band (S8-20 §5b) now counts and filters them. */
export const REL_BAND: Record<'strong' | 'weak' | 'none' | 'cannot', string> = { strong: 'band-big', weak: 'band-small', none: 'band-none', cannot: 'band-cannot' };
export const REL_STATES = ['strong', 'weak', 'none', 'cannot'] as const;
export const relParts = (by: Record<string, number>): BandPart[] => REL_STATES.map((k) => ({ id: REL_BAND[k], state: k, n: by[k] ?? 0, word: t(`baro.relation.state.${k}`) }));
export const relCounts = (rows: RelRow[]): Record<string, number> => { const by: Record<string, number> = {}; for (const r of rows) if (!r.part) by[r.views.all.state] = (by[r.views.all.state] ?? 0) + 1; return by; };
export function RelationResult(p: BodyProps) {
  const { d, y } = useRel(p);
  if (!d) return null;
  const main = relOrder(d.rows).filter((r) => !r.part), by = relCounts(d.rows);
  const name = (k: string) => d.xs.find((x) => x.key === k)?.name ?? k;
  const head: [string, string][] = [[t('baro.relation.p.y'), t(yTerm(y))]];
  const rows: [string, string][] = [
    [t('baro.relation.r.data'), t('baro.relation.line', { n: d.n_points, g: d.n_cells })],
    [t('baro.relation.r.mind'), t('baro.relation.notCause')],
  ];
  return (
    <div data-testid="relation-result" data-n={main.length} data-strong={by.strong ?? 0}>
      <DetailRows rows={head} />
      <div style={{ padding: '0 12px' }}><StateBar parts={relParts(by)} testid="relation-result-bar" /></div>
      <ul className="core-detail-list t-body" data-testid="relation-result-lines" data-n={main.length}>
        {main.map((r) => { const v = r.views.all, k = v.state as keyof typeof REL_BAND;
          return <li key={r.x} data-band={REL_BAND[k]} data-x={r.x} data-state={v.state}>
            <i aria-hidden style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 4, background: bandColor(REL_BAND[k]), marginRight: 6 }} />
            {`${name(r.x)} — ${t(`baro.relation.state.${v.state}`)}${v.rho != null ? ` · ρ ${fmt(v.rho, 2)}` : ''}`}</li>; })}
      </ul>
      <DetailRows rows={rows} />
    </div>);
}
