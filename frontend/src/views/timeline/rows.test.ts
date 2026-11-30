import { describe, expect, it } from 'vitest';
import type { Timeline, TimelineRoll } from '../../api';
import { buildRows, equipOrder, niceTicks, timeTicks, scopeTimeline, shareColor, stripes, windowRows } from './rows';

const roll = (product: string): TimelineRoll => ({
  roll_id: `R@${product}`, product, start: '2026-11-05T08:00:00', end: '2026-11-05T09:00:00', n_bars: 1, n_ng: 0, bar_from: 1, bar_to: 1,
  layers: 100, mean: 1, n_values: 1, shape_counts: {}, layouts: [4], cam_off: 0, head_cut: false, in_progress: false, bars: [[0, 3600]], gaps: [],
});
const tl: Timeline = {
  metric: 'Tilt', unit: 'µm', period: ['2026-11-05T08:00:00', '2026-11-05T09:00:00'], site: 's', equipments: [
    { equip_id: 'EQ10', model: 'M2', models: ['M2'], n_rolls: 1, worst: 5, le_c: 0.5, rolls: [roll('M2')] },
    { equip_id: 'EQ2', model: 'M1', models: ['M1'], n_rolls: 3, worst: null, le_c: null, rolls: [roll('M1'), roll('M1'), roll('M1')] },
    { equip_id: 'EQ1', model: 'M1', models: ['M1', 'M3'], n_rolls: 2, worst: 9, le_c: 0.1, rolls: [roll('M1'), roll('M3')] },
  ],
};
const ids = (o: Parameters<typeof equipOrder>[1]) => equipOrder(tl, o).map((e) => e.equip_id);

describe('② equipment rows', () => {
  it('sorts by name (numeric), worst first (none last) and roll count', () => {
    expect(ids({ q: '', sort: 'name', model: null })).toEqual(['EQ1', 'EQ2', 'EQ10']);
    expect(ids({ q: '', sort: 'bad', model: null })).toEqual(['EQ1', 'EQ10', 'EQ2']);
    expect(ids({ q: '', sort: 'rolls', model: null })).toEqual(['EQ2', 'EQ1', 'EQ10']);
    expect(ids({ q: '', sort: 'le_c', model: null })).toEqual(['EQ10', 'EQ1', 'EQ2']); // C 이하 비율 높은 순, none last
  });
  it('grade stripes only when the bars average ≥ 2 px and the roll has grades', () => {
    const r = { ...roll('M1'), bars: [[0, 10], [10, 20], [20, 30]] as [number, number][], grades: ['A', 'B', null] as ('A' | 'B' | null)[] };
    expect(stripes(r, 6)).toBe(true);
    expect(stripes(r, 5.9)).toBe(false); // 1.97 px a bar → one colour for the roll
    expect(stripes({ ...r, grades: undefined }, 600)).toBe(false);
  });
  it('searches equipment names and models; a model filter keeps only its rolls', () => {
    expect(ids({ q: 'eq1', sort: 'name', model: null })).toEqual(['EQ1', 'EQ10']);
    expect(ids({ q: 'm3', sort: 'name', model: null })).toEqual(['EQ1']);
    const m3 = equipOrder(tl, { q: '', sort: 'name', model: 'M3' });
    expect(m3.map((e) => [e.equip_id, e.rolls.length])).toEqual([['EQ1', 1]]);
  });
  it('groups by model; a collapsed model keeps its header only', () => {
    const rows = buildRows(tl, { q: '', sort: 'name', group: true, collapsed: new Set(['M2']), model: null });
    expect(rows.map((r) => (r.kind === 'group' ? `#${r.model}:${r.n}${r.collapsed ? '-' : ''}` : r.equip))).toEqual(['#M1:2', 'EQ1', 'EQ2', '#M2:1-']);
  });
  it('draws only the visible rows ± 10', () => {
    expect(windowRows(0, 300, 30, 155)).toEqual([0, 20]);
    expect(windowRows(3000, 300, 30, 155)).toEqual([90, 120]);
    expect(windowRows(4500, 300, 30, 155)).toEqual([140, 155]);
    expect(windowRows(0, 300, 30, 0)).toEqual([0, 0]);
  });
});

// 7단계 차례 3 (U-152): a window's scope on the timeline — its target's equipment · the fence's models · the rolls that overlap
// the period (the maps' rule) · nothing for the old frame (null).
describe('scopeTimeline', () => {
  const r = (product: string, start: string, end: string) => ({ product, start, end });
  const tl = { metric: 'm', equipments: [
    { equip_id: 'EQ1', rolls: [r('M1', '2026-11-01T00:00:00', '2026-11-01T05:00:00'), r('M2', '2026-11-02T00:00:00', '2026-11-03T05:00:00')] },
    { equip_id: 'EQ2', rolls: [r('M2', '2026-11-05T00:00:00', '2026-11-05T05:00:00')] },
  ] };
  const ids = (t: typeof tl) => t.equipments.map((e) => `${e.equip_id}:${e.rolls.length}`);
  it('null · an empty scope: as it is (the old frame)', () => {
    expect(scopeTimeline(tl, null)).toBe(tl);
    expect(scopeTimeline(tl, { eqs: null, models: null, from: null, to: null })).toBe(tl);
  });
  it('the target\'s equipment · the fence\'s models · the period (overlap) — an equipment left with none is dropped', () => {
    expect(ids(scopeTimeline(tl, { eqs: new Set(['EQ2']), models: null, from: null, to: null }))).toEqual(['EQ2:1']);
    expect(ids(scopeTimeline(tl, { eqs: null, models: new Set(['M1']), from: null, to: null }))).toEqual(['EQ1:1']);
    expect(ids(scopeTimeline(tl, { eqs: null, models: null, from: '2026-11-03T00:00:00', to: '2026-11-04T00:00:00' }))).toEqual(['EQ1:1']); // (begun before, running in)
    expect(ids(scopeTimeline(tl, { eqs: null, models: null, from: '2026-11-04T00:00:00', to: null }))).toEqual(['EQ2:1']);
  });
});

// 7단계 차례 3 걸음 2 (S7-34 §2): a roll's C-or-worse share on the grade colours — 0 % = A, then B · C · D · E at 5 · 15 · 35 · 70 %.
describe('shareColor', () => {
  const tok: Record<string, string> = { 'rank-1': '#2E9960', 'rank-2': '#A5D05A', 'rank-3': '#FFDD55', 'rank-4': '#F58A1F', 'rank-5': '#EF5350' };
  const c = (n: string) => tok[n];
  it('0 % is A · the stops are the grades · between them a mix · over 70 % E · none for no value', () => {
    expect(shareColor(0, c)).toBe('rgb(46,153,96)');
    expect(shareColor(5, c)).toBe('rgb(165,208,90)');
    expect(shareColor(70, c)).toBe('#EF5350');
    expect(shareColor(100, c)).toBe('#EF5350');
    expect(shareColor(10, c)).toBe('rgb(210,215,88)'); // (half-way B → C)
    expect(shareColor(null, c)).toBeNull();
  });
});

// S7-40 §2: the time axis rule shared by the timeline and the 관리도 · the 관리도's value ticks.
describe('timeTicks · niceTicks', () => {
  it('days at local midnights; hours only when a day is wide enough, on the step from midnight', () => {
    const t0 = new Date(2026, 10, 9, 10, 0).getTime(), t1 = new Date(2026, 10, 12, 8, 0).getTime();
    const narrow = timeTicks(t0, t1, 300);
    expect(narrow.days).toEqual([new Date(2026, 10, 10).getTime(), new Date(2026, 10, 11).getTime(), new Date(2026, 10, 12).getTime()]);
    expect(narrow.hours).toEqual([]);
    const wide = timeTicks(t0, t1, 4000);
    expect(wide.hours.length).toBeGreaterThan(0);
    expect(wide.hours.every((t) => { const x = new Date(t); return (x.getHours() * 60 + x.getMinutes()) % 180 === 0 || (x.getHours() * 60 + x.getMinutes()) % 60 === 0; })).toBe(true);
  });
  it('round steps inside the span', () => {
    expect(niceTicks(0, 10)).toEqual([0, 2, 4, 6, 8, 10]);
    expect(niceTicks(-0.075, 0.837)).toEqual([0, 0.2, 0.4, 0.6, 0.8]);
    expect(niceTicks(3, 3)).toEqual([3]);
  });
});
