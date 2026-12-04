// rc5 #3 (S7_설비원인_걸음0 §1 — '공통 부품 하나': 설비 '대상'): the equipment windows' detail pane '대상' — one part for all.
// One equipment: its name label (models with their rolls · rolls · bars (NG) · the period · the rolls' worst grades · the
// last three records). Several: a small table (equipment · models · rolls · bars · period) — the one in view marked; a
// row pressed is the frame's '지금 묶음' (lead — the following windows read it). From the explorer's tree (already read —
// nothing asked) but the records (the window's records question, the same answer the timeline · control chart use).
import { useMemo } from 'react';
import { DetailRows } from '../core/frame';
import { useResult } from '../core/results';
import { t } from '../core/terms';
import type { BodyProps } from '../core/windows/kind';
import type { TargetRef } from '../core/targets/types';
import { type EquipRecords, recordsQuestion } from './eqview/timelineMarks';
import { baroTree } from './treeRef';
import { REP } from './rep';
import { rollMark } from './explorer';

const LIST_MAX = 40;
const day = (s: string | null | undefined) => (s ? s.replace('T', ' ').slice(5, 16) : '');
const KIND: Record<string, string> = { stop: '긴 정지', maintenance: '유지보수', camera: '카메라 조정', consumable: '소모품 교체', other: '기타' };

type EqSum = { id: string; models: { name: string; rolls: number }[]; rolls: number; bars: number; ng: number; from: string | null; to: string | null; worst: Record<string, number> };

/** An equipment's sums from the explorer's tree (null: its models not read yet). */
export function eqSum(root: string, eq: string): EqSum | null {
  const tree = baroTree(); if (!tree) return null;
  const er: TargetRef = { root, kind: 'eq', id: eq };
  const ps = tree.children(er, {});
  if (!ps) return null;
  const out: EqSum = { id: eq, models: [], rolls: 0, bars: 0, ng: 0, from: null, to: null, worst: {} };
  for (const p of ps) {
    const rs = tree.children(p, {}) ?? [];
    out.models.push({ name: tree.describe(p).label, rolls: rs.length });
    for (const r of rs) {
      const i = tree.describe(r);
      out.rolls += 1; out.bars += i.count ?? 0; out.ng += i.ng ?? 0;
      if (i.start && (!out.from || i.start < out.from)) out.from = i.start;
      const e = i.end ?? i.start;
      if (e && (!out.to || e > out.to)) out.to = e;
      if (i.mark) out.worst[i.mark] = (out.worst[i.mark] ?? 0) + 1;
    }
  }
  return out;
}

/** The equipment the window draws: its units at the equipment level (a deeper unit reads up to its equipment). */
function eqsOf(p: BodyProps): { root: string; ids: string[]; cur: string | null } {
  const tree = baroTree();
  const root = p.resolved.units[0]?.ref.root ?? '';
  const up = (r: TargetRef): string | null => { let x: TargetRef | null | undefined = r; for (let i = 0; x && i < 8; i++) { if (x.kind === 'eq') return x.id; x = tree?.parent(x); } return null; };
  const pages = (p.resolved.pages ?? []).map(up).filter((x): x is string => !!x);
  const units = p.resolved.units.map((u) => up(u.ref)).filter((x): x is string => !!x);
  const whole = p.resolved.units.some((u) => u.ref.kind !== 'eq' && !up(u.ref)); // (the data set whole)
  const all = whole && tree ? (tree.children(tree.rootRef(root), {}) ?? []).map((r) => r.id) : [];
  const ids = [...new Set(pages.length ? pages : units.length ? units : all)];
  return { root, ids, cur: pages.length ? units[0] ?? null : null };
}

/** '대상': one equipment's name label · several: their table. */
export function EqTargetPart(p: BodyProps) {
  const { root, ids, cur } = eqsOf(p);
  const one = ids.length === 1 ? ids[0] : cur;
  const q = useMemo(() => (root && one ? recordsQuestion(root, p.resolved.key, [one]) : null), [root, one, p.resolved.key]);
  const rr = useResult(`${p.win}:eqtarget`, q, 'sum');
  const recs = one ? (((rr.cell?.data ?? null) as EquipRecords | null)?.records[one] ?? []) : [];
  if (!ids.length) return null;
  if (one && (ids.length === 1 || cur)) {
    const s = eqSum(root, one);
    const grades = s ? Object.keys(s.worst).sort().map((g) => `${g} ${s.worst[g]}`).join(' · ') : '';
    const rows: [string, string][] = s ? [
      [t('baro.ed.eq'), one],
      [t('baro.ed.models'), s.models.map((m) => `${m.name} (${t('baro.ed.rollsN', { n: m.rolls })})`).join(' · ')],
      [t('baro.ed.rolls'), `${s.rolls}`],
      [t('baro.ed.bars'), s.ng ? t('baro.ed.barsNg', { n: s.bars, ng: s.ng }) : `${s.bars}`],
      [t('baro.ed.period'), s.from ? `${day(s.from).slice(0, 5)} ~ ${day(s.to).slice(0, 5)}` : '—'], // (S7-72 §1 ①: dates only — the times wrapped the line)
      ...(grades ? [[t('baro.ed.grades'), grades] as [string, string]] : []),
      [t('baro.ed.records'), recs.length ? recs.slice(-3).reverse().map((r) => `${day(r.at)} ${KIND[r.kind] ?? r.kind}${r.memo ? ` — ${r.memo}` : ''}`).join(' · ') : rr.cell ? t('baro.ed.noRecords') : t('baro.ed.reading')],
    ] : [[t('baro.ed.eq'), one], [t('baro.ed.models'), t('baro.ed.reading')]];
    return <div className="baro-detail-part" data-testid="eq-target-part" data-eq={one} data-n={ids.length}><DetailRows rows={rows} />
      <RepRolls root={root} eq={one} lead={p.lead} />
      {ids.length > 1 && <EqTable root={root} ids={ids} cur={one} lead={p.lead} />}</div>;
  }
  return <div className="baro-detail-part" data-testid="eq-target-part" data-n={ids.length}><EqTable root={root} ids={ids} cur={null} lead={p.lead} /></div>;
}

function EqTable({ root, ids, cur, lead }: { root: string; ids: string[]; cur: string | null; lead?: (r: TargetRef | null) => void }) {
  const shown = ids.slice(0, LIST_MAX);
  return (
    <table className="t-body" data-testid="eq-target-table" style={{ borderCollapse: 'collapse', margin: '8px 12px 0', width: 'calc(100% - 24px)' }}>
      <thead><tr>{['eq', 'models', 'rolls', 'bars', 'period'].map((k) => <th key={k} className="t-label" style={{ textAlign: k === 'eq' || k === 'period' ? 'left' : 'right', padding: '2px 6px' }}>{t(`baro.ed.col.${k}`)}</th>)}</tr></thead>
      <tbody>{shown.map((id) => { const s = eqSum(root, id); return (
        <tr key={id} data-eq={id} aria-current={id === cur || undefined} style={{ cursor: lead ? 'pointer' : undefined, fontWeight: id === cur ? 700 : 400 }} onClick={() => lead?.({ root, kind: 'eq', id })}>
          <td style={{ padding: '2px 6px' }}>{id}</td><td style={{ textAlign: 'right', padding: '2px 6px' }}>{s?.models.length ?? ''}</td>
          <td style={{ textAlign: 'right', padding: '2px 6px' }}>{s?.rolls ?? ''}</td><td style={{ textAlign: 'right', padding: '2px 6px' }}>{s?.bars ?? ''}</td>
          <td style={{ padding: '2px 6px' }}>{s?.from ? `${day(s.from).slice(0, 5)} ~ ${day(s.to).slice(0, 5)}` : ''}</td></tr>); })}</tbody>
      {ids.length > shown.length && <tfoot><tr><td colSpan={5} className="muted" style={{ padding: '2px 6px' }}>{t('baro.ed.more', { n: ids.length - shown.length })}</td></tr></tfoot>}
    </table>
  );
}

/** rc6 걸음 4 (걸음 0 §4-3): one equipment's marked rolls — ★ the representative · ◆ ◇ the most different, per model (the same
 *  marks and tooltips as the explorer's and the matrix's — a letter, never colour alone) · a row pressed: that roll is '지금 묶음'. */
function RepRolls({ root, eq, lead }: { root: string; eq: string; lead?: (r: TargetRef | null) => void }) {
  const tree = baroTree();
  if (!REP.on || !tree) return null;
  const rows: { sym: string; tip: string; model: string; roll: string; ref: TargetRef }[] = [];
  for (const m of tree.children({ root, kind: 'eq', id: eq }, {}) ?? []) for (const r of tree.children(m, {}) ?? []) {
    const mk = rollMark(r);
    if (mk) rows.push({ ...mk, model: tree.describe(m).label, roll: tree.describe(r).label, ref: r });
  }
  if (!rows.length) return null;
  const ord = (s: string) => ['★', '◆', '◇'].indexOf(s);
  rows.sort((a, b) => a.model.localeCompare(b.model) || ord(a.sym) - ord(b.sym));
  return (
    <table className="t-body" data-testid="eq-target-rep" style={{ borderCollapse: 'collapse', margin: '8px 12px 0', width: 'calc(100% - 24px)' }}>
      <caption className="t-label" style={{ textAlign: 'left', padding: '2px 6px', whiteSpace: 'nowrap' }}>{t('baro.ed.rep.title')}</caption>
      <thead><tr>{['mark', 'models', 'rolls'].map((k) => <th key={k} className="t-label" style={{ textAlign: 'left', padding: '2px 6px' }}>{t(`baro.ed.col.${k}`)}</th>)}</tr></thead>
      <tbody>{rows.map((x) => (
        <tr key={x.ref.id} data-sym={x.sym} title={`${x.tip}\n${t('baro.ed.rep.press')}`} style={{ cursor: lead ? 'pointer' : undefined }} onClick={() => lead?.(x.ref)}>
          <td style={{ padding: '2px 6px', fontWeight: 700, color: x.sym === '◆' ? '#C62828' : undefined }} aria-label={x.tip}>{x.sym}</td>
          <td style={{ padding: '2px 6px', whiteSpace: 'nowrap' }}>{x.model}</td><td style={{ padding: '2px 6px', whiteSpace: 'nowrap' }}>{x.roll}</td></tr>))}</tbody>
    </table>
  );
}

export const EQ_DETAIL = { target: EqTargetPart };
