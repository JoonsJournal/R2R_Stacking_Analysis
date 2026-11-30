// 7단계 차례 3 걸음 3 (검토 S7-37 §2): what the timeline window lays on rc8's timeline — one phenomenon's marks (a dot on
// each roll where it came out · per row 'k / n' — or 'a / b' while the labels are read) and the equipment records (a line
// at its time, read only). The colours and stripes stay rc8's (S7-35a). The questions ask the same rule as the map's cell.
import type { Question } from '../../core/results';
import type { Fence } from '../../core/targets/types';
import { periodOf } from '../period';
import type { Analysis } from '../server';

export type MarkState = 'hit' | 'none' | 'unseen' | 'pending';
export type RollMarks = { ph: string; rolls: { eq: string; product: string; roll: string; state: MarkState }[]; eqs: Record<string, { n: number; read: number; seen: number; hit: number }> };
export type EquipRecords = { records: Record<string, { id: string; eq: string; at: string; kind: string; memo: string }[]> };

const cond = (fence: Fence, eqs: string[]) => {
  const p = periodOf(fence);
  return { ...(eqs.length ? { eqs } : {}), ...(fence.only?.model?.length ? { models: [...fence.only.model] } : {}), ...(p?.from ? { from: p.from } : {}), ...(p?.to ? { to: p.to } : {}) };
};
export function marksQuestion(root: string, target: string, fence: Fence, eqs: string[], ph: string): Question {
  return { what: 'eqview.rollmarks', root, target, cond: { ph, ...cond(fence, eqs) } };
}
export function recordsQuestion(root: string, target: string, eqs: string[]): Question {
  return { what: 'eqview.records', root, target, cond: eqs.length ? { eqs } : {} };
}
const qs = (c: Record<string, unknown>, keys: string[]) => { const u = new URLSearchParams(); for (const k of keys) { const v = Array.isArray(c[k]) ? (c[k] as unknown[]).join(',') : c[k]; if (v != null && v !== '') u.set(k, String(v)); } return u.toString(); };
export const EQVIEW_ROLLMARKS: Analysis = { url: (q) => `/eqview/rollmarks?${qs(q.cond ?? {}, ['ph', 'eqs', 'models', 'from', 'to'])}`,
  prepare: (q) => `/eqview/phenom/ensure?front=${encodeURIComponent(Array.isArray(q.cond?.eqs) ? (q.cond!.eqs as string[]).join(',') : '')}` }; // (as the map: the labels' reading started for the target first)
export const EQVIEW_RECORDS: Analysis = { url: (q) => { const s = qs(q.cond ?? {}, ['eqs']); return `/eqview/records${s ? `?${s}` : ''}`; } };

/** A roll's mark by the timeline's key ("eq|product|roll") · a row's words: 'k / n' when every roll is read, else 'a / b'. */
export function markIndex(m: RollMarks | null): { state: (key: string) => MarkState | null; row: (eq: string) => { text: string; reading: boolean } | null } {
  const by = new Map((m?.rolls ?? []).map((r) => [`${r.eq}|${r.product}|${r.roll}`, r.state]));
  return {
    state: (k) => by.get(k) ?? null,
    row: (eq) => { const e = m?.eqs[eq]; if (!e) return null; return e.read < e.n ? { text: `계산 ${e.read} / ${e.n}`, reading: true } : { text: `${e.hit} / ${e.seen}`, reading: false }; },
  };
}
