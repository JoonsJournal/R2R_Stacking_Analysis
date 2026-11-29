// 7단계 차례 1 걸음 3-3 (S7_차례1_걸음0 §4 — 결과의 이름): the ONE place the map windows (A · the equipment × model grid ·
// the detail pane) make their question — the same target, fence and options give the same question, so the result store
// asks once and every window reads it. The target's equipment come from its units (a data set: all — none named); the
// fence gives the models and the period (the server makes the target's key itself — the screen never does).
import type { Question } from '../../core/results/types';
import type { Fence } from '../../core/targets/types';
import { unitsOfKey } from '../../core/targets';
import { periodOf } from '../period';
import type { Analysis } from '../server';

export type MapOpt = { kind: 'A' | 'B'; ph?: string };

/** The equipment a target names (an equipment unit itself · a model's · a roll's · a bar's) — none for a data set. */
export function eqsOf(target: string): string[] {
  const out: string[] = [];
  for (const u of unitsOfKey(target)) {
    if (u.ref.kind === 'dataset') continue;
    const e = u.ref.id.split('|')[0];
    if (e && !out.includes(e)) out.push(e);
  }
  return out.sort();
}

export function mapQuestion(root: string, target: string, fence: Fence | undefined, opt: MapOpt): Question {
  const f = fence ?? {};
  const named = eqsOf(target), only = f.only?.eq ?? [];
  const eqs = named.length ? (only.length ? named.filter((e) => only.includes(e)) : named) : [...only].sort();
  const p = periodOf(f);
  const cond: Record<string, unknown> = {};
  if (eqs.length) cond.eqs = eqs;
  if (f.only?.model?.length) cond.models = [...f.only.model].sort();
  if (p?.from) cond.from = p.from;
  if (p?.to) cond.to = p.to;
  return { what: 'eqview.map', root, target, cond, opt: { kind: opt.kind, ...(opt.kind === 'B' && opt.ph ? { ph: opt.ph } : {}) } };
}

const enc = encodeURIComponent;
const list = (v: unknown) => (Array.isArray(v) ? v.map(String).join(',') : '');

/** The analysis: its answer's address (`piece`: grid · split) and `ensure` — the data set's L1 job started when rows are
 *  missing; always ready at once (the window draws what there is · its cells not yet labelled are 'pending'). */
export const EQVIEW_MAP: Analysis = {
  url: (q, piece) => {
    const c = q.cond ?? {}, o = q.opt ?? {};
    const p = new URLSearchParams({ kind: String(o.kind ?? 'A'), piece: piece === 'split' ? 'split' : 'grid' });
    if (o.ph) p.set('ph', String(o.ph));
    if (list(c.eqs)) p.set('eqs', list(c.eqs));
    if (list(c.models)) p.set('models', list(c.models));
    if (c.from) p.set('from', String(c.from));
    if (c.to) p.set('to', String(c.to));
    return `/eqview/map?${p}`;
  },
  prepare: (q) => `/eqview/phenom/ensure?front=${enc(list(q.cond?.eqs))}`,
};
