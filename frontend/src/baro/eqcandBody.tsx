// 7단계 차례 6 (S7_차례6_걸음0_실험후보 · PRECHECK_7 J · Q7 · 검토 S7-47): 실험 후보 — "어느 설비를 먼저 잡을까": one row per
// equipment with what the equipment windows already answered (backend eqview/candidates — no new number): rc8's call · the
// equipment effect and its interval (설비 순위's) · the B / C ratio · the date trend · the sample · the phenomena that came out
// most (map A) · the split's word for one phenomenon (map B) · what is missing to tell them apart. The first order is the
// ranking's; a column head sorts by it (rows without a value stay at the bottom). The ranking columns are the data set's
// computation ('전체 기준' — the pick narrows the rows only, as 설비 순위); the phenomena · split are the target's. A row
// pressed is the window's; a right click is the equipment's quick menu; a double click: the detail pane looks at it.
import { DetailRows } from '../core/frame';
import { useEffect, useMemo } from 'react';
import { useResult, type Question } from '../core/results';
import { color, theme } from '../core/style/theme';
import { t } from '../core/terms';
import type { BodyProps, OptionDef } from '../core/windows/kind';
import { CLS_COLOR } from '../views/timeline/CompareView';
import { ClsBar } from './eqrankHead';
import { EffectBar } from './effectBar';
import { Gauge } from './resultGauge';
import { fmt } from '../lib/format';
import { colMark, rowMark, rowTip, splitLine, splitWeak, type ColWord, type RowWord } from './eqview/splitWords';
import { PH7 } from './eqmapOptions';
import type { Analysis } from './server';
import { useWindowHandlers } from '../core/app/handlers';

/** The ratio as times — the body table's 'x배' (rc9 S8-27c ①, merged: the gauge's value and the rc9 detail rows say the same). */
export const badRatioText = (v: number | null | undefined): string => (v == null ? '–' : `${fmt(v, 2)}${t('baro.eqcand.p.badX')}`);
import { runXlsx } from './exportJob';

export type CandNext = { k: 'sample'; bars: number; rolls: number; min_bars?: number; min_rolls?: number } | { k: 'phen_pending' } | { k: 'phen_short'; read: number }
  | { k: 'split_cannot'; why: string; more?: number | null } | { k: 'split_trend' } | { k: 'trend'; dir: string };
export type CandRank = { cls: string; effect: number | null; ci_lo: number | null; ci_hi: number | null; q: number | null; raw: number | null; bad_ratio: number | null;
  bad_observed: number | null; trend: string | null; n_bars: number; n_rolls: number };
export type CandRow = { equip: string; rank: CandRank | null; phen: { ph: string; v: number; hit: number; seen: number; trend: boolean }[]; ph_state: 'ok' | 'pending' | 'short' | 'none';
  read: number; split: RowWord | null; next: CandNext[];
  /** 걸음 4 (by ep): the model · its quality cell (the C / B share of its bars) · the model's split word. */
  model?: string; q?: { state: string; v: number | null; lo: number | null; hi: number | null; hit: number; n: number; rolls: number; trend: boolean }; split_col?: ColWord | null };
export type Cands = { available: boolean; note: string | null; cut: string; ph: string; by?: 'eq' | 'ep'; levels: { judge_min_bars?: number; judge_min_rolls?: number }; n_all: number;
  n_bars: number; n_rolls: number; judged: number; split_groups: number | null; split_can: number; split_n: number; l1?: { state?: string; done?: number; total?: number } | null; rows: CandRow[] };

export const EQCAND_OPTIONS: OptionDef[] = [
  { key: 'cut', term: 'baro.opt.eqsummary.cut', scope: 'window', type: 'pick', toolsOne: true, initial: 'C', calc: true, onTarget: 'keep', place: { tools: 10, menu: true },
    values: [{ id: 'B', term: 'baro.opt.eqsummary.cut.B' }, { id: 'C', term: 'baro.opt.eqsummary.cut.C' }] },
  { key: 'ph', term: 'baro.opt.eqcand.ph', scope: 'window', type: 'pick', initial: 'settle', calc: true, onTarget: 'keep', place: { detail: true, menu: true },
    values: PH7.map((id) => ({ id, term: `baro.eqmap.ph.${id}` })) },
  { key: 'judged', term: 'baro.opt.eqcand.judged', scope: 'window', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { tools: 20, menu: true } },
  // (걸음 4: the rows — per equipment (first) or per equipment × model; the ranking columns stay the equipment's)
  { key: 'by', term: 'baro.opt.eqcand.by', scope: 'window', type: 'pick', toolsOne: true, initial: 'eq', calc: true, onTarget: 'keep', place: { tools: 12, menu: true },
    values: [{ id: 'eq', term: 'baro.opt.eqcand.by.eq' }, { id: 'ep', term: 'baro.opt.eqcand.by.ep' }] },
];

const enc = (o: Record<string, string>) => new URLSearchParams(Object.entries(o).filter(([, v]) => v)).toString();
export const EQVIEW_CANDIDATES: Analysis = { url: (q) => `/eqview/candidates?${enc({ cut: String(q.cond?.cut ?? 'C'), ph: String(q.cond?.ph ?? 'settle'), by: q.cond?.by === 'ep' ? 'ep' : '', eqs: Array.isArray(q.cond?.eqs) ? (q.cond!.eqs as string[]).join(',') : '' })}` };
export function candQuestion(root: string, target: string, eqs: string[], cut: string, ph: string, by: 'eq' | 'ep' = 'eq'): Question {
  return { what: 'eqview.candidates', root, target, cond: { cut, ph, ...(by === 'ep' ? { by } : {}), ...(eqs.length ? { eqs } : {}) } };
}

const SAMPLE = new Set(['표본 적음', '자료 부족']);
/** '다음에 확인할 것' in words (the first · the rest in the tooltip) — the split's 'cannot' is said once above the table when
 *  the split is weak (현장 4 일: the usual), so it is not repeated on every row then. */
export function nextWords(n: CandNext[], weak: boolean): string[] {
  return n.filter((x) => !(weak && x.k === 'split_cannot')).map((x) => (x.k === 'sample' ? t('baro.eqcand.next.sample', { b: x.bars, r: x.rolls, mb: x.min_bars ?? '–', mr: x.min_rolls ?? '–' })
    : x.k === 'phen_pending' ? t('baro.eqcand.next.phenPending') : x.k === 'phen_short' ? t('baro.eqcand.next.phenShort', { n: x.read })
      : x.k === 'split_cannot' ? (x.more ? t('baro.eqcand.next.splitMore', { n: x.more }) : t('baro.eqcand.next.split')) : x.k === 'split_trend' ? t('baro.eqcand.next.splitTrend')
        : t('baro.eqcand.next.trend')));
}

type Key = 'equip' | 'cls' | 'effect' | 'bad' | 'n' | 'phen';
const CLS_ORDER = ['문제', '보통', '우수', '표본 적음', '자료 부족'];
const val = (r: CandRow, k: Key): number | string | null => (k === 'equip' ? r.equip : k === 'cls' ? (r.rank ? CLS_ORDER.indexOf(r.rank.cls) : null)
  : k === 'effect' ? r.rank?.effect ?? null : k === 'bad' ? (r.q ? r.q.v : r.rank?.bad_ratio ?? null) : k === 'n' ? (r.q ? r.q.n : r.rank?.n_bars ?? null) : r.phen[0]?.v ?? null);
/** Rows sorted by a column (null: the server's order) — rows without a value at the bottom either way. */
export function sortRows(rows: CandRow[], by: { k: Key; dir: 1 | -1 } | null): CandRow[] {
  if (!by) return rows;
  return [...rows].sort((a, b) => { const x = val(a, by.k), y = val(b, by.k);
    if (x == null || y == null) return x == null && y == null ? 0 : x == null ? 1 : -1;
    return (typeof x === 'string' ? x.localeCompare(String(y)) : x - (y as number)) * by.dir; });
}

/** rc9 §5 실험 후보 숲 그림: per equipment (one row each — the ranking is the equipment's in either row kind) its effect and
 *  interval as the server gave them · the bars at or under B and at or under C (this answer's cut and the other cut's
 *  answer — B only = ≤ B − ≤ C) · the largest effect first; rows without an effect left out. */
export type ForestRow = { equip: string; cls: string; effect: number; lo: number | null; hi: number | null; few: boolean; c: number | null; b: number | null; n: number };
export function forestRows(rows: CandRow[], other: CandRow[] | null, cut: 'B' | 'C'): ForestRow[] {
  const seen = new Set<string>(), alt = new Map((other ?? []).map((r) => [r.equip, r.rank?.bad_observed ?? null] as const));
  const out: ForestRow[] = [];
  for (const r of rows) {
    const k = r.rank;
    if (seen.has(r.equip) || !k || k.effect == null || k.cls === '자료 부족') continue;
    seen.add(r.equip);
    const here = k.bad_observed ?? null, there = alt.has(r.equip) ? alt.get(r.equip)! : null;
    const atC = cut === 'C' ? here : there, atB = cut === 'B' ? here : there;
    out.push({ equip: r.equip, cls: k.cls, effect: k.effect, lo: k.ci_lo, hi: k.ci_hi, few: k.cls === '표본 적음', c: atC, b: atB != null && atC != null ? Math.max(0, atB - atC) : null, n: k.n_bars });
  }
  return out.sort((a, b) => b.effect - a.effect || a.equip.localeCompare(b.equip));
}

/** The forest beside the table: x = the table's own effect axis (0 the vertical line) · point = effect · whiskers = the
 *  interval · right: the share of bars at or under C (dark) and B only (light) stacked. */
function EqcandForest({ rows, lim, col }: { rows: ForestRow[]; lim: number; col: (n: string) => string }) {
  const RH = 18, LW = 74, AX = 160, BW = 90, top = 18, W = LW + AX + 12 + BW + 8, X = (v: number) => LW + ((v + lim) / (2 * lim)) * AX;
  const share = rows.reduce((m, r) => (r.n > 0 && r.c != null ? Math.max(m, (r.c + (r.b ?? 0)) / r.n) : m), 0) || 1;
  return (
    <svg data-testid="eqcand-forest" data-n={rows.length} width={W} height={top + rows.length * RH + 6} role="img" aria-label={t('baro.eqcand.forest')} style={{ flex: 'none', color: col('text-2') }}>
      <text x={LW} y={11} fontSize={10} fill="currentColor">{t('baro.eqcand.forestEffect')}</text>
      <text x={LW + AX + 12} y={11} fontSize={10} fill="currentColor">{t('baro.eqcand.forestBC')}</text>
      <line x1={X(0)} x2={X(0)} y1={top - 2} y2={top + rows.length * RH} stroke={col('stroke-3')} />
      {rows.map((r, i) => { const y = top + i * RH + RH / 2, c = CLS_COLOR[r.cls] ?? col('stroke-3'), bw = (v: number | null) => (v != null && r.n > 0 ? (BW * v) / r.n / share : 0);
        return (
          <g key={r.equip} data-testid="eqcand-forest-row" data-equip={r.equip} data-v={r.effect} data-lo={r.lo ?? ''} data-hi={r.hi ?? ''} data-c={r.c ?? ''} data-b={r.b ?? ''}>
            <title>{`${r.equip} · ${r.effect >= 0 ? '+' : ''}${fmt(r.effect, 2)} (${fmt(r.lo ?? NaN, 2)} ~ ${fmt(r.hi ?? NaN, 2)}) · ${t('baro.eqcand.forestTip', { c: r.c ?? '–', b: r.b ?? '–', n: r.n })}`}</title>
            <text x={LW - 6} y={y + 4} fontSize={11} textAnchor="end" fill={col('text-1')}>{r.equip}</text>
            {r.lo != null && r.hi != null && <><line x1={X(r.lo)} x2={X(r.hi)} y1={y} y2={y} stroke={c} strokeWidth={2} strokeDasharray={r.few ? '3 2' : undefined} />
              <line x1={X(r.lo)} x2={X(r.lo)} y1={y - 4} y2={y + 4} stroke={c} /><line x1={X(r.hi)} x2={X(r.hi)} y1={y - 4} y2={y + 4} stroke={c} /></>}
            <circle cx={X(r.effect)} cy={y} r={3.5} fill={r.few ? 'none' : c} stroke={c} />
            <rect x={LW + AX + 12} y={y - 5} width={bw(r.c)} height={10} fill={CLS_COLOR['문제']} />
            <rect x={LW + AX + 12 + bw(r.c)} y={y - 5} width={bw(r.b)} height={10} fill={CLS_COLOR['문제']} fillOpacity={0.35} />
          </g>); })}
    </svg>);
}

export function EqcandBody({ resolved, win, opt, tip, menu, look, report, say, view, lead }: BodyProps) {
  const th = theme();
  const col = (n: string) => color(n, th);
  const root = resolved.units[0]?.ref.root ?? '';
  const whole = resolved.units.every((u) => u.from.some((f) => f.kind === 'dataset'));
  const eqKey = whole ? '' : resolved.units.map((u) => u.ref.id).join(',');
  const cut = opt.cut === 'B' ? 'B' : 'C', ph = PH7.includes(String(opt.ph)) ? String(opt.ph) : 'settle', rowBy: 'eq' | 'ep' = opt.by === 'ep' ? 'ep' : 'eq';
  const q = useMemo(() => (root ? candQuestion(root, resolved.key, eqKey ? eqKey.split(',') : [], cut, ph, rowBy) : null), [root, resolved.key, eqKey, cut, ph, rowBy]);
  const r = useResult(win, q, 'sum');
  const d = (r.cell?.data ?? null) as Cands | null;
  // (rc9 §5 숲 그림: the other cut's answer — its ≤ B / ≤ C counts for the stacked bars; the same question the [B | C] switch asks)
  const q2 = useMemo(() => (root ? candQuestion(root, resolved.key, eqKey ? eqKey.split(',') : [], cut === 'C' ? 'B' : 'C', ph, rowBy) : null), [root, resolved.key, eqKey, cut, ph, rowBy]);
  const d2 = (useResult(`${win}~cut`, q2, 'sum').cell?.data ?? null) as Cands | null;
  // (걸음 3: the ribbon's 'Excel 로' — the server writes the same rows: sheets 후보 · 조건)
  const xurl = `/api/eqview/candidates.xlsx?${enc({ cut, ph, eqs: eqKey, by: rowBy === 'ep' ? 'ep' : '', dataset: root })}`;
  useWindowHandlers(win, { 'export.xlsx': () => { void runXlsx(xurl, `experiment_candidates_${cut}${rowBy === 'ep' ? '_ep' : ''}.xlsx`, (s) => say?.(s)); } }, (id) => id !== 'export.xlsx' || !!d);
  // (rc5 #1 · remount_check R3: the table's order is kept in the view — a hidden tab's body is taken down)
  const by = (view.get('eqcand.by') as { k: Key; dir: 1 | -1 } | null | undefined) ?? null;
  const setBy = (f: (b: { k: Key; dir: 1 | -1 } | null) => { k: Key; dir: 1 | -1 } | null) => view.set('eqcand.by', f(by));
  // (rc5 #3: the row pressed is the window's view — the detail pane's '선택 항목' reads it)
  const picked = (view.get('eqcand.picked') as string | null | undefined) ?? null;
  const setPicked = (v: string | null) => view.set('eqcand.picked', v);
  const rows = useMemo(() => sortRows((d?.rows ?? []).filter((x) => !opt.judged || (x.rank && !SAMPLE.has(x.rank.cls))), by), [d, by, opt.judged]);
  const forest = useMemo(() => forestRows(rows, d2?.rows ?? null, cut), [rows, d2, cut]); // (the table's rows — the same numbers in the same set)
  useEffect(() => { report?.({ line: d ? t(d.by === 'ep' ? 'baro.eqcand.lineEp' : 'baro.eqcand.line', { a: d.rows.length, b: d.n_all }) : null }); }, [d?.rows.length, d?.n_all, d?.by, resolved.key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return <div className="small muted" data-testid="eqcand-body" style={{ padding: 12 }}>{t('baro.eqcand.loading')}</div>;
  const cc = { eq: [d.split_can, d.split_n] as [number, number], model: [0, 0] as [number, number] };
  const weak = splitWeak({ groups: d.split_groups ?? 0 }, cc);
  const lim = rows.reduce((m, x) => Math.max(m, Math.abs(x.rank?.ci_lo ?? 0), Math.abs(x.rank?.ci_hi ?? 0)), 0.5); // (the rows' common axis — no spread: K-1)
  const AX = 120, X = (v: number) => ((v + lim) / (2 * lim)) * AX;
  const hatch = `repeating-linear-gradient(45deg, color-mix(in srgb, ${col('stroke-3')} 40%, transparent) 0 2px, transparent 2px 8px)`; // (faint — the words over it stay legible)
  const head = (k: Key | null, label: string, whole = false) => (
    <th style={{ textAlign: 'left', whiteSpace: 'nowrap', padding: '2px 6px', cursor: k ? 'pointer' : undefined, color: col('text-2') }} data-testid={k ? `eqcand-h-${k}` : undefined}
      onClick={k ? () => setBy((b) => (b?.k === k ? (b.dir === 1 ? { k, dir: -1 } : null) : { k, dir: 1 })) : undefined}>
      {label}{whole && <sup title={t('baro.eqcand.wholeTip')} style={{ color: col('text-3') }}> {t('baro.eqcand.whole')}</sup>}{by?.k === k ? (by.dir === 1 ? ' ▲' : ' ▼') : ''}</th>);
  const pending = d.rows.some((x) => x.ph_state === 'pending');
  return (
    <div className="small" data-testid="eqcand-body" data-n={rows.length} data-weak={weak ? 1 : 0} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 10 }}>
      <div data-testid="eqcand-head" style={{ color: col('text-2') }}>{t(d.by === 'ep' ? 'baro.eqcand.headEp' : 'baro.eqcand.head', { a: d.rows.length, b: d.n_all, bars: d.n_bars.toLocaleString(), rolls: d.n_rolls.toLocaleString() })}</div>
      <div style={{ color: col('text-3') }}>{t('baro.eqcand.notCause')} · {t('baro.eqcand.emptyNext')}</div>
      {!d.available && <div className="warn-txt" data-testid="eqcand-off">{d.note}</div>}
      {d.available && d.rows.length > 0 && d.judged === 0 && <div className="warn-txt" data-testid="eqcand-few">{t('baro.eqcand.few', { b: d.levels.judge_min_bars ?? 50, r: d.levels.judge_min_rolls ?? 5 })}</div>}
      {pending && <div data-testid="eqcand-pending" style={{ color: col('text-3') }}>{t('baro.eqcand.pending', { a: d.l1?.done ?? 0, b: d.l1?.total ?? 0 })}</div>}
      {weak && <div data-testid="eqcand-split-line" style={{ color: col('text-3') }}>{t('baro.eqcand.splitHead', { ph: t(`baro.eqmap.ph.${ph}`) })} {splitLine({ groups: d.split_groups ?? 0 }, cc)}</div>}
      <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', marginTop: 6 }}>
      <table style={{ borderCollapse: 'collapse' }} data-testid="eqcand-table"><thead><tr>
        {head('equip', '설비')}{head('cls', '판정', true)}{head('effect', '설비 효과 %p', true)}{head('bad', d.by === 'ep' ? `${cut} 이하 몫` : `${cut} 이하 ÷ 기대`, d.by !== 'ep')}{head(null, '추세', true)}{head('n', '표본', d.by !== 'ep')}
        {head('phen', '주 현상')}{!weak && head(null, `가름 — ${t(`baro.eqmap.ph.${ph}`)}`)}{head(null, '다음에 확인할 것')}
      </tr></thead><tbody>
        {rows.map((x) => { const k = x.rank, off = !d.available || !k || k.cls === '자료 부족', few = k?.cls === '표본 적음', nx = nextWords(x.next, weak), sm = rowMark(x.split ?? undefined), ep = !!x.q, dim = ep ? 0.45 : 1, cm = colMark(x.split_col ?? undefined);
          const cell = (child: React.ReactNode, hatched = false, extra: React.CSSProperties = {}) => <td style={{ padding: '2px 6px', whiteSpace: 'nowrap', ...(hatched ? { background: hatch } : {}), ...extra }}>{child}</td>;
          return (
            <tr key={`${x.equip}|${x.model ?? ''}`} data-testid="eqcand-row" data-equip={x.equip} data-model={x.model ?? ''} data-cls={k?.cls ?? ''} data-picked={picked === x.equip ? 1 : 0} style={{ cursor: 'pointer', background: picked === x.equip ? col('surface-2') : undefined }}
              onClick={() => { const off = picked === x.equip; setPicked(off ? null : x.equip); lead?.(off ? null : ep && x.model ? { root, kind: 'product', id: `${x.equip}|${x.model}` } : { root, kind: 'eq', id: x.equip }); }} /* (잇기 대조표 E16: a row by equipment × model leads that model) */ onDoubleClick={() => look(ep && x.model ? { root, kind: 'product', id: `${x.equip}|${x.model}` } : { root, kind: 'eq', id: x.equip })}
              onContextMenu={(ev) => { ev.preventDefault(); tip(null, 0, 0); menu({ root, kind: 'eq', id: x.equip }, ev.clientX, ev.clientY); }}>
              {cell(<b>{x.equip}{ep ? ` · ${x.model}` : ''}</b>)}
              {cell(off ? (k?.cls === '자료 부족' ? `자료 부족 · bar ${k.n_bars}` : '—') : <span style={{ opacity: dim }} title={ep ? t('baro.eqcand.eqValue') : undefined}><i aria-hidden style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 5, background: CLS_COLOR[k!.cls], marginRight: 4 }} />{few ? '표본 적음 — 판정하지 않음' : k!.cls}</span>, off)}
              {cell(off || k!.effect == null ? '' : (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, opacity: (few ? 0.5 : 1) * dim }} data-testid="eqcand-effect" data-v={k!.effect}>
                  <svg width={AX} height={10} aria-hidden><line x1={X(0)} x2={X(0)} y1={0} y2={10} stroke={col('stroke-3')} />
                    {k!.ci_lo != null && k!.ci_hi != null && <line x1={X(k!.ci_lo)} x2={X(k!.ci_hi)} y1={5} y2={5} stroke={CLS_COLOR[k!.cls]} strokeWidth={2} strokeDasharray={few ? '3 2' : undefined} />}
                    <circle cx={X(k!.effect!)} cy={5} r={3} fill={few ? 'none' : CLS_COLOR[k!.cls]} stroke={CLS_COLOR[k!.cls]} /></svg>
                  {`${k!.effect! >= 0 ? '+' : ''}${fmt(k!.effect!, 2)} (${fmt(k!.ci_lo ?? NaN, 2)} ~ ${fmt(k!.ci_hi ?? NaN, 2)})`}{k!.q != null ? ` · q ${fmt(k!.q, 3)}` : ''}</span>), off)}
              {ep ? cell(x.q!.v == null ? '—' : <span data-testid="eqcand-epq" data-v={x.q!.v}>{`${fmt(x.q!.v * 100, 1)} % · ${x.q!.hit}개`}</span>) : cell(off ? '' : k!.bad_ratio == null ? <span title={t('baro.eqcand.badNone')} data-testid="eqcand-bad-none">—</span> : <span data-testid="eqcand-bad" data-v={k!.bad_ratio}>{`${fmt(k!.bad_ratio, 2)}배 · ${k!.bad_observed ?? 0}개`}</span>, off)} {/* (rc8's funnel ratio: observed ÷ the model mix's expected) */}
              {cell(off ? '' : <span style={{ opacity: dim }}>{k!.trend === '악화' ? '↘ 악화' : k!.trend === '개선' ? '↗ 개선' : ''}</span>, off)}
              {cell(ep ? `bar ${x.q!.n} · 롤 ${x.q!.rolls}` : k ? `bar ${k.n_bars} · 롤 ${k.n_rolls}` : '—')}
              {cell(x.ph_state === 'pending' && !x.phen.length ? <span style={{ color: col('text-3') }}>계산 중</span>
                : x.ph_state === 'short' ? `읽은 롤 ${x.read}` : x.phen.map((p) => `${t(`baro.eqmap.ph.${p.ph}`)} ${p.hit} / ${p.seen}`).join(' · ') || '—', x.ph_state === 'short', { maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis' })}
              {!weak && <td style={{ padding: '2px 6px', whiteSpace: 'nowrap' }} title={rowTip(x.equip, x.split ?? undefined).join('\n')} data-testid="eqcand-split" data-word={x.split?.word ?? ''}>{sm?.text ?? '—'}{ep && cm?.text ? ` · ${cm.text}` : ''}</td>}
              <td style={{ padding: '2px 6px', whiteSpace: 'nowrap' }} title={nx.join('\n')} data-testid="eqcand-next" data-k={x.next.map((n) => n.k).join(',')}>
                {nx.length ? <>{nx[0]}{nx.length > 1 && <span style={{ color: col('text-3') }}> 외 {nx.length - 1}</span>}</> : ''}</td>
            </tr>); })}
      </tbody></table>
      {forest.length > 0 && <EqcandForest rows={forest} lim={lim} col={col} />}
      </div>
      {!rows.length && <div data-testid="eqcand-none" style={{ marginTop: 8 }}>{t('baro.eqcand.none')}</div>}
      <div style={{ marginTop: 8, color: col('text-3') }} data-testid="eqcand-legend">{t('baro.eqcand.legend', { cut })}</div>
    </div>
  );
}

/** rc5 #3 (S7_설비원인 §1 — 실험 후보의 세 탭): the same question as the body (the store answers once). */
function useCands(p: BodyProps) {
  const root = p.resolved.units[0]?.ref.root ?? '';
  const whole = p.resolved.units.every((u) => u.from.some((f) => f.kind === 'dataset'));
  const eqKey = whole ? '' : p.resolved.units.map((u) => u.ref.id).join(',');
  const cut = p.opt.cut === 'B' ? 'B' : 'C', ph = PH7.includes(String(p.opt.ph)) ? String(p.opt.ph) : 'settle', rowBy: 'eq' | 'ep' = p.opt.by === 'ep' ? 'ep' : 'eq';
  const q = useMemo(() => (root ? candQuestion(root, p.resolved.key, eqKey ? eqKey.split(',') : [], cut, ph, rowBy) : null), [root, p.resolved.key, eqKey, cut, ph, rowBy]);
  const r = useResult(p.win, q, 'sum');
  return (r.cell?.data ?? null) as Cands | null;
}
/** '선택 항목': the pressed row's grounds — its class · effect (95 %) · the share under the cut · the phenomena · the split · what to check next. */
export function EqcandPicked(p: BodyProps) {
  const d = useCands(p);
  const eq = (p.view.get('eqcand.picked') as string | null | undefined) ?? null;
  if (!d) return null;
  const x = eq ? d.rows.find((r) => r.equip === eq) : null;
  if (!x) return <div className="t-body muted" style={{ padding: '0 12px' }} data-testid="eqcand-picked" data-eq="">{t('baro.eqcand.pickHint')}</div>;
  const k = x.rank, f = (v: number | null | undefined, n = 2) => (v == null ? '–' : v.toFixed(n));
  const rows: [string, string][] = [
    ...(k ? [[t('baro.eqcand.p.n'), t('baro.eqcand.p.nv', { b: k.n_bars, r: k.n_rolls })] as [string, string]] : []), // (rc10 #14: class · effect · the share under the cut are the pictures above)
    ...(x.phen.length ? [[t('baro.eqcand.p.phen'), x.phen.map((h) => `${t(`baro.eqmap.ph.${h.ph}`)} ${f(h.v * 100, 0)} % (${h.hit}/${h.seen})${h.trend ? ' ↗' : ''}`).join(' · ')] as [string, string]] : []),
    ...(x.split ? [[t('baro.eqcand.p.split'), `${x.split.word}${x.split.why ? ` — ${x.split.why}` : ''}`] as [string, string]] : []),
    ...(x.next.length ? [[t('baro.eqcand.p.next'), nextWords(x.next, false).join(' · ')] as [string, string]] : []),
  ];
  return <div data-testid="eqcand-picked" data-eq={x.equip}><DetailRows rows={[[t('baro.ed.eq'), x.equip]]} />
    {k && <EffectBar e={k} id="eqcand-pick-eff" />}{k && k.bad_ratio != null && <Gauge a={k.bad_ratio} b={Math.max(2, k.bad_ratio)} mark={1} label={t('baro.eqcand.p.bad')} value={badRatioText(k.bad_ratio)} tip={t('baro.eqcand.p.badTip')} testid="eqcand-pick-bad" />}
    <DetailRows rows={rows} /></div>;
}
/** '결과' (rc10 #13 · 차례 25): the rows by class as one stacked bar — 설비 순위's (#9 · GradeDistBar's form · a part = that class's
 *  rows ÷ the rows · rc8's colours · counts in the balloons · the rows without a class a grey part '판정 없음') · the conditions one line. */
export function EqcandResult(p: BodyProps) {
  const d = useCands(p);
  if (!d) return null;
  const none = t('baro.eqcand.p.none');
  const rows: [string, string][] = [[t('baro.eqcand.r.cond'), t('baro.eqcand.r.condv', { cut: d.cut, ph: t(`baro.eqmap.ph.${d.ph}`), a: d.rows.length, b: d.n_all, j: d.judged })]];
  return <div data-testid="eqcand-result" data-n={d.rows.length}><ClsBar id="eqcand-cls" effects={d.rows.map((r) => ({ cls: r.rank?.cls ?? none }))} colors={CLS_COLOR} extra={[none]} /><DetailRows rows={rows} /></div>;
}
