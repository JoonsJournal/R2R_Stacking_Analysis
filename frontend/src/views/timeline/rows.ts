// ② rows: search, sort and model grouping of the equipments, and the window of rows a virtual list draws.
import type { GradeDist, Timeline, TimelineEquipment, TimelineRoll } from '../../api';

export type SortKey = 'le_c' | 'le_b' | 'bad' | 'name' | 'rolls';
/** 'le_c' (C 이하 bar 비율 높은 순) is the default (PLAN H4), 'le_b' with the [B | C] choice on B (H14); the URL keeps any other choice. */
export const SORTS: [SortKey, string][] = [['le_c', 'C 이하 비율 높은 순'], ['le_b', 'B 이하 비율 높은 순'], ['name', '이름'], ['bad', '나쁜 순'], ['rolls', '롤 수']];
export const DEFAULT_SORT: SortKey = 'le_c';
export type Density = 'dense' | 'normal';
export const ROW_PX: Record<Density, number> = { dense: 18, normal: 30 };

export type Row =
  | { kind: 'group'; model: string; n: number; collapsed: boolean }
  | { kind: 'equip'; equip: string; model: string | null; rolls: TimelineRoll[]; worst: number | null; dist: GradeDist | null };

export interface RowOptions { q: string; sort: SortKey; group: boolean; collapsed: ReadonlySet<string>; model: string | null }

const byName = (a: TimelineEquipment, b: TimelineEquipment) => a.equip_id.localeCompare(b.equip_id, 'en', { numeric: true });

/** Equipments in display order. C 이하 비율 = the largest share of C-or-worse bars first (none last);
 *  나쁜 순 = the worst roll mean first (none last); 롤 수 = most rolls first; ties by name. Search = part of the equipment name or of a model, any case. */
export function equipOrder(tl: Timeline, o: Pick<RowOptions, 'q' | 'sort' | 'model'>): TimelineEquipment[] {
  const q = o.q.trim().toLowerCase();
  const list = tl.equipments
    .map((e) => (o.model ? { ...e, rolls: e.rolls.filter((r) => r.product === o.model) } : e))
    .filter((e) => !o.model || e.rolls.length)
    .filter((e) => !q || e.equip_id.toLowerCase().includes(q) || (e.models ?? []).some((m) => m.toLowerCase().includes(q)));
  const worst = (e: TimelineEquipment) => e.worst ?? -Infinity;
  const leC = (e: TimelineEquipment) => e.le_c ?? -Infinity;
  const leB = (e: TimelineEquipment) => e.le_b ?? -Infinity;
  return list.sort((a, b) => (o.sort === 'bad' ? worst(b) - worst(a) : o.sort === 'le_c' ? leC(b) - leC(a) : o.sort === 'le_b' ? leB(b) - leB(a)
    : o.sort === 'rolls' ? (b.n_rolls ?? b.rolls.length) - (a.n_rolls ?? a.rolls.length) : 0) || byName(a, b));
}

/** The rows of the list: equipments, under a model header each when grouped (a collapsed model shows its header only). */
export function buildRows(tl: Timeline, o: RowOptions): Row[] {
  const eqs = equipOrder(tl, o);
  const row = (e: TimelineEquipment): Row => ({ kind: 'equip', equip: e.equip_id, model: e.model ?? null, rolls: e.rolls, worst: e.worst ?? null,
    dist: e.grade_dist ?? null });
  if (!o.group) return eqs.map(row);
  const by = new Map<string, TimelineEquipment[]>();
  eqs.forEach((e) => { const m = e.model ?? '(제품 모델 없음)'; by.set(m, [...(by.get(m) ?? []), e]); });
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
export const STRIPE_PX = 2; // ② grade stripes once a bar is this wide on average, else one colour for the roll (PLAN 5.9)

/** True when the roll draws one grade colour per bar (stripes): it has grades and its bars average ≥ STRIPE_PX. */
export function stripes(r: TimelineRoll, widthPx: number): boolean {
  return !!r.grades && r.grades.length > 0 && r.bars.length > 0 && widthPx / r.bars.length >= STRIPE_PX;
}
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

/** 7단계 차례 3 (U-152 · S7_차례3_걸음0 §3): a 2판 window's scope — the equipment of its target and the fence's models and
 *  period (the rolls that OVERLAP it — the maps' rule, S7-23 §3). null = everything (the old frame). Equipment left with
 *  no roll are dropped. */
export type TimelineScope = { eqs: ReadonlySet<string> | null; models: ReadonlySet<string> | null; from: string | null; to: string | null;
  /** 걸음 2 (S7-33 §2): in a window the picks are the window's — the rolls picked ("eq|product|roll"), a click and a right
   *  click handed to it (the old frame: none — its own 선택한 롤) */
  picked?: ReadonlySet<string>;
  onPick?: (key: string, mods: { ctrl: boolean; shift: boolean }) => void;
  onMenu?: (key: string, x: number, y: number) => void;
  /** 걸음 3 (S7-37 §2): one phenomenon's marks (a roll's state by its key) · a row's words · the equipment records */
  markOf?: (key: string) => 'hit' | 'none' | 'unseen' | 'pending' | null;
  rowMark?: (eq: string) => { text: string; reading: boolean } | null;
  records?: Record<string, { id: string; at: string; kind: string; memo: string }[]>;
  markPick?: { value: string; values: { id: string; label: string }[]; set: (v: string) => void };
  /** 검토 S7-57e §2-1: the colour index — the window's option (its tool row); rc8's select is in the crumbs a window does not draw */
  metric?: string;
  /** S7-57e §2-1: rc8's [처음 상태로] — the screen puts its reset here; the window's tool-row command calls it */
  reset?: { current: (() => void) | null };
  /** rc5 #1 (R2): the folded model groups — the window keeps them (a hidden tab's body is taken down) */
  folded?: { first: string[]; set: (f: string[]) => void };
  /** 걸음 5: each equipment's change point (C-or-worse share — the 관리도's answer) */
  changes?: Record<string, { t0: string; before: number; after: number }>;
  /** the rows drawn and the data set's equipment (the window's head: '설비 n / N' when fewer) */
  onCount?: (shown: number, all: number) => void };
export function scopeTimeline<T extends { equipments: { equip_id: string; rolls: { product: string; start: string | null; end: string | null }[] }[] }>(tl: T, s: TimelineScope | null): T {
  if (!s || (!s.eqs && !s.models && !s.from && !s.to)) return tl;
  const a = s.from ? ms(s.from) : -Infinity, b = s.to ? ms(s.to) : Infinity;
  const keep = (r: { product: string; start: string | null; end: string | null }) => (!s.models || s.models.has(r.product))
    && (!s.from && !s.to || (ms(r.start) <= b && (Number.isNaN(ms(r.end)) ? ms(r.start) : ms(r.end)) >= a));
  const equipments = tl.equipments.filter((e) => !s.eqs || s.eqs.has(e.equip_id))
    .map((e) => (s.models || s.from || s.to ? { ...e, rolls: e.rolls.filter(keep) } : e)).filter((e) => e.rolls.length > 0);
  return { ...tl, equipments };
}

/** 7단계 차례 3 걸음 2 (검토 S7-34 §2 — the meaning kept: one roll = one colour = its quality): a roll's C-or-worse share on the
 *  grade colours — 0 % = grade A's green (seen on any paper — rc8's ramp sank 0 % into the dark paper), up through B · C · D to
 *  E's red. The stops are where the share reads as each grade's colour (a display choice — said in the legend). */
export const SHARE_STOPS: [number, string][] = [[0, 'rank-1'], [5, 'rank-2'], [15, 'rank-3'], [35, 'rank-4'], [70, 'rank-5']];
export function shareColor(share: number | null, colorOf: (name: string) => string): string | null {
  if (share == null || Number.isNaN(share)) return null;
  const v = Math.max(0, Math.min(100, share));
  const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  let i = SHARE_STOPS.length - 1;
  while (i > 0 && SHARE_STOPS[i][0] > v) i--;
  if (i === SHARE_STOPS.length - 1) return colorOf(SHARE_STOPS[i][1]);
  const [a, ca] = SHARE_STOPS[i], [b, cb] = SHARE_STOPS[i + 1], f = (v - a) / (b - a);
  const x = rgb(colorOf(ca)), y = rgb(colorOf(cb));
  return `rgb(${x.map((u, k) => Math.round(u + (y[k] - u) * f)).join(',')})`;
}

/** The time axis (rc8 ② — moved here from TimelineView so the 관리도 uses the same rule, 7단계 차례 3 · S7-40 §2): days always;
 *  then the finest step of 10 min … 12 h whose labels are ≥ 48 px apart, from local midnight (03:00, 06:00 … line up). */
export const MINUTE_STEPS = [10, 15, 30, 60, 120, 180, 360, 720];
export function timeTicks(t0: number, t1: number, width: number): { days: number[]; hours: number[] } {
  const days: number[] = [];
  const d = new Date(t0); d.setHours(0, 0, 0, 0);
  for (let t = d.getTime() + 86400_000; t < t1; t += 86400_000) days.push(t);
  const pxMin = (60_000 / (t1 - t0)) * width;
  const step = MINUTE_STEPS.find((m) => m * pxMin >= 48);
  const hours: number[] = [];
  if (step && pxMin * 1440 > 120) {
    for (let t = d.getTime(); t < t1; t += step * 60_000) {
      const x = new Date(t);
      if (t > t0 && (x.getHours() * 60 + x.getMinutes()) % step === 0 && (x.getHours() || x.getMinutes())) hours.push(t);
    }
  }
  return { days, hours };
}

/** A few round values over [lo, hi] (the 관리도's value axis — 1 · 2 · 5 × 10ⁿ steps, about n of them). */
export function niceTicks(lo: number, hi: number, n = 5): number[] {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), m = raw / p;
  const step = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
  const out: number[] = [];
  const dp = Math.max(0, -Math.floor(Math.log10(step)) + 1);
  for (let k = Math.ceil(lo / step); k * step <= hi + step * 1e-9; k++) out.push(Number((k * step).toFixed(dp)) + 0); // (+ 0: no −0)
  return out;
}
