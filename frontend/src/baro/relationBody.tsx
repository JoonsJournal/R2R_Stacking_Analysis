// 7단계 차례 6 (S7_차례6_걸음0_관계보기 · PRECHECK_7 K · U-131 · 검토 S7-47 §2 — rc4 = 셈 · 길 + 한눈표): 관계 보기의 한눈표 —
// one index Y (the option) against every parameter, over the target's rolls (backend eqview/relation — nothing reckoned
// here): each row a parameter, three views side by side (전체 · 같은 설비 × 모델 안 · 층 수 맞춤), each with its state, ρ and
// interval and 'n · 유효 약 n_eff · 칸 G'; rows grouped by the whole view's state (강 → 약 → 없음 → 판단 불가), the largest |ρ|
// first. What cannot be judged is hatched with what is missing (never a colour alone — rule 144). The head always says
// '함께 나온다 ≠ 때문이다' and '층 수가 섞였을 수 있음'. The points' drawings are rc5.
import { Fragment, useEffect, useMemo, useState } from 'react';
import { RelationPoints } from './relationPoints';
import { useWindowHandlers } from '../core/app/handlers';
import { runXlsx } from './exportJob';
import { useResult, type Question } from '../core/results';
import { color, theme } from '../core/style/theme';
import { t } from '../core/terms';
import type { BodyProps, OptionDef } from '../core/windows/kind';
import { fmt } from '../lib/format';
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

export function RelationBody({ resolved, win, opt, report, say }: BodyProps) {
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
  const [px, setPx] = useState<string | null>(null); // (차례 6 걸음 3: the row pressed — its points' drawing above the table)
  useEffect(() => { setPx(null); }, [y, resolved.key]);
  useEffect(() => { report?.({ line: d ? t('baro.relation.line', { n: d.n_points, g: d.n_cells }) : null }); }, [d?.n_points, d?.n_cells, resolved.key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return <div className="small muted" data-testid="relation-body" style={{ padding: 12 }}>{t('baro.relation.loading')}</div>;
  const name = (k: string) => d.xs.find((x) => x.key === k)?.name ?? k;
  const hatch = `repeating-linear-gradient(45deg, color-mix(in srgb, ${col('stroke-3')} 40%, transparent) 0 2px, transparent 2px 8px)`;
  const tone: Record<RelView['state'], string> = { strong: col('text-1'), weak: col('text-1'), none: col('text-3'), cannot: col('text-3'), part: col('text-3') };
  const mixedY = d.y_layers_rho != null && Math.abs(d.y_layers_rho) >= 0.3;
  const cell = (v: RelView, key: string) => (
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
      {px && <RelationPoints win={win} root={root} target={resolved.key} eqs={eqKey ? eqKey.split(',') : []} y={y} x={px} xName={name(px)} yName={t(yTerm(y))} onClose={() => setPx(null)} />}
      <table style={{ borderCollapse: 'collapse', marginTop: 6 }} data-testid="relation-table"><thead><tr style={{ color: col('text-2') }}>
        <th style={{ textAlign: 'left', padding: '2px 8px' }}>{t('baro.relation.col.x')}</th><th style={{ textAlign: 'left', padding: '2px 8px' }}>{t('baro.relation.view.all')}</th>
        <th style={{ textAlign: 'left', padding: '2px 8px' }}>{t('baro.relation.view.within')}</th><th style={{ textAlign: 'left', padding: '2px 8px' }}>{t('baro.relation.view.layers')}</th>
        <th style={{ textAlign: 'left', padding: '2px 8px' }}>{t('baro.relation.col.layers')}</th></tr></thead><tbody>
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
