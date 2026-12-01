// 7단계 차례 8 걸음 2 (S7_차례8_걸음0_보고서_옵션 §1-1 · 검토 S7-55 §2): the ribbon's 품질 보고서 in the 2판 — the target the
// eqview windows use (the picked equipment ∩ the explorer's equipment filter · its models · its period; nothing picked: the
// filter's, or the data set whole) as one xlsx job with the 2판's sheets (extra=1). rc8's ② [xlsx] button is as it was.
import type { Fence, TargetRef } from '../core/targets/types';
import { periodOf } from './period';

/** The report's address (the job is made from it — exportJob.xlsxJob) · null: the picked equipment are all outside the filter. */
export function qualityReportUrl(root: string | null | undefined, members: TargetRef[], fence: Fence | undefined): string | null {
  const named: string[] = [];
  for (const m of members) { if (m.kind === 'dataset') continue; const e = m.id.split('|')[0]; if (e && !named.includes(e)) named.push(e); }
  const only = fence?.only?.eq ?? [];
  const eqs = named.length ? (only.length ? named.filter((e) => only.includes(e)) : named) : [...only].sort();
  if (named.length && !eqs.length) return null;
  const p = fence ? periodOf(fence) : null;
  const q = new URLSearchParams();
  if (eqs.length) q.set('eqs', eqs.join(','));
  if (fence?.only?.model?.length) q.set('models', [...fence.only.model].sort().join(','));
  if (p?.from) q.set('from', p.from);
  if (p?.to) q.set('to', p.to);
  q.set('extra', '1');
  if (root) q.set('dataset', root);
  return `/api/reports/quality.xlsx?${q}`;
}
