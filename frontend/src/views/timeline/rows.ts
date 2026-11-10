// ② rows: search, sort and model grouping of the equipments, and the window of rows a virtual list draws.
import type { Timeline, TimelineEquipment, TimelineRoll } from '../../api';

export type SortKey = 'bad' | 'name' | 'rolls';
export const SORTS: [SortKey, string][] = [['name', '이름'], ['bad', '나쁜 순'], ['rolls', '롤 수']];
export type Density = 'dense' | 'normal';
export const ROW_PX: Record<Density, number> = { dense: 18, normal: 30 };

export type Row =
  | { kind: 'group'; model: string; n: number; collapsed: boolean }
  | { kind: 'equip'; equip: string; model: string | null; rolls: TimelineRoll[]; worst: number | null };

export interface RowOptions { q: string; sort: SortKey; group: boolean; collapsed: ReadonlySet<string>; model: string | null }

const byName = (a: TimelineEquipment, b: TimelineEquipment) => a.equip_id.localeCompare(b.equip_id, 'en', { numeric: true });

/** Equipments in display order. 나쁜 순 = the worst roll mean first (none last); 롤 수 = most rolls first;
 *  ties by name. Search = part of the equipment name or of a model, any case. */
export function equipOrder(tl: Timeline, o: Pick<RowOptions, 'q' | 'sort' | 'model'>): TimelineEquipment[] {
  const q = o.q.trim().toLowerCase();
  const list = tl.equipments
    .map((e) => (o.model ? { ...e, rolls: e.rolls.filter((r) => r.product === o.model) } : e))
    .filter((e) => !o.model || e.rolls.length)
    .filter((e) => !q || e.equip_id.toLowerCase().includes(q) || (e.models ?? []).some((m) => m.toLowerCase().includes(q)));
  const worst = (e: TimelineEquipment) => e.worst ?? -Infinity;
  return list.sort((a, b) => (o.sort === 'bad' ? worst(b) - worst(a) : o.sort === 'rolls' ? (b.n_rolls ?? b.rolls.length) - (a.n_rolls ?? a.rolls.length) : 0)
    || byName(a, b));
}

/** The rows of the list: equipments, under a model header each when grouped (a collapsed model shows its header only). */
export function buildRows(tl: Timeline, o: RowOptions): Row[] {
  const eqs = equipOrder(tl, o);
  const row = (e: TimelineEquipment): Row => ({ kind: 'equip', equip: e.equip_id, model: e.model ?? null, rolls: e.rolls, worst: e.worst ?? null });
  if (!o.group) return eqs.map(row);
  const by = new Map<string, TimelineEquipment[]>();
  eqs.forEach((e) => { const m = e.model ?? '(모델 없음)'; by.set(m, [...(by.get(m) ?? []), e]); });
  const out: Row[] = [];
  [...by.keys()].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).forEach((m) => {
    const es = by.get(m)!;
    const collapsed = o.collapsed.has(m);
    out.push({ kind: 'group', model: m, n: es.length, collapsed });
    if (!collapsed) es.forEach((e) => out.push(row(e)));
  });
  return out;
}

/** [first, last) rows to draw for a scroll position: the visible ones ± `extra`. */
export function windowRows(scrollTop: number, viewH: number, rowH: number, n: number, extra = 10): [number, number] {
  const a = Math.max(0, Math.floor(scrollTop / rowH) - extra);
  const b = Math.min(n, Math.ceil((scrollTop + viewH) / rowH) + extra);
  return [a, Math.max(a, b)];
}

export const TICK_PX = 6; // bar boundary ticks once a bar is this wide on average
export const ms = (s: string | null) => (s ? new Date(s).getTime() : NaN);

/** The bar under the mouse (1-based position in the roll, start / end) for the tooltip. */
export function barAt(r: TimelineRoll, t: number): { i: number; start: number; end: number; restart: boolean } | null {
  const t0 = ms(r.start);
  const sec = (t - t0) / 1000;
  const i = r.bars.findIndex((b) => sec >= b[0] && sec <= b[1]);
  if (i < 0) return null;
  const b = r.bars[i];
  return { i: i + 1, start: t0 + b[0] * 1000, end: t0 + b[1] * 1000, restart: b.length === 3 };
}
