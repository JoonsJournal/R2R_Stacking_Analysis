// 5단계 차례 5 (S5_차례5_걸음0_사슬_진단_경향.md · review S5-10): the rolls 품질 사슬 · 롤 경향 · 진단 take — one model (the
// window's unit), the rolls picked (its marks) in the matrix's order; only the model picked: the period's first roll (Q4 —
// rc8's `heatRolls`). The matrix's answer (the cards' very question — final grade · bar order · the group's period) gives the
// order, the first roll and a bar's roll.
import { useMemo } from 'react';
import { periodOf } from './period';
import type { RollMatrix } from '../api';
import { useResult, type Question } from '../core/results';
import { keyOf, type TargetRef } from '../core/targets/types';
import type { BodyProps } from '../core/windows/kind';

export function useModelRolls(resolved: BodyProps['resolved'], _view: BodyProps['view'], win: string, fence: BodyProps['fence']) {
  const u = resolved.units[0];
  const model = u?.ref.kind === 'product' ? u.ref : null;
  const [eq, product] = model ? model.id.split('|') : ['', ''];
  const target = model ? `ok|whole|${keyOf(model)}[]` : '';
  const marks = u?.marks ?? [];
  const cur0 = resolved.cur.ref;
  const picked = useMemo(() => marks.filter((x) => x.kind === 'roll').map((x) => x.id.split('|').slice(2).join('|')), [resolved.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const selUid = marks.find((x) => x.kind === 'bar')?.id ?? (cur0?.kind === 'bar' ? cur0.id : null);
  const period = periodOf(fence);
  const qM = useMemo<Question | null>(() => (model ? { what: 'matrix', root: model.root, target, opt: { metric: 'final_grade', col_mode: 'bar', ...(period?.from ? { from: period.from } : {}), ...(period?.to ? { to: period.to } : {}) } } : null), [target, period?.from, period?.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const rM = useResult(`${win}:m`, qM, 'sum');
  // (S7-78 §3 · night 12/2 scenario_walk: while the model changes the store shows the previous model's answer, marked `old` —
  //  its rolls are another model's: a chain asked EQ011's model with EQ018's roll (404). Only this question's answer is read)
  const m = (rM.cell && !rM.cell.old ? rM.cell.data ?? null : null) as RollMatrix | null;
  const rows = useMemo(() => m?.rows.map((r) => r.roll_id) ?? [], [m]);
  const rolls = useMemo(() => {
    if (!picked.length) return rows.length ? [rows[0]] : []; // (Q4: only the model — the period's first roll, rc8's)
    const at = new Map(rows.map((r, i) => [r, i]));
    return [...picked].sort((a, b) => (at.get(a) ?? 1e9) - (at.get(b) ?? 1e9) || a.localeCompare(b, undefined, { numeric: true }));
  }, [picked, rows]);
  const rollOfUid = (uid: string | null): string | null => {
    if (!uid || !m) return null;
    const i = m.cells.uid.indexOf(uid);
    return i < 0 ? null : m.rows[m.cells.row[i]]?.roll_id ?? null;
  };
  const rollRef = (roll: string): TargetRef => ({ root: model?.root ?? '', kind: 'roll', id: `${eq}|${product}|${roll}` });
  const rollRefs = useMemo(() => rolls.map(rollRef), [rolls.join(','), model?.root]); // eslint-disable-line react-hooks/exhaustive-deps
  return { model, eq, product, target, picked, selUid, period, rM, m, rows, rolls, rollOfUid, rollRef, rollRefs };
}
