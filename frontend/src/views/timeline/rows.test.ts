import { describe, expect, it } from 'vitest';
import type { Timeline, TimelineRoll } from '../../api';
import { buildRows, equipOrder, windowRows } from './rows';

const roll = (product: string): TimelineRoll => ({
  roll_id: `R@${product}`, product, start: '2026-11-05T08:00:00', end: '2026-11-05T09:00:00', n_bars: 1, n_ng: 0, bar_from: 1, bar_to: 1,
  layers: 100, mean: 1, n_values: 1, shape_counts: {}, layouts: [4], cam_off: 0, head_cut: false, in_progress: false, bars: [[0, 3600]], gaps: [],
});
const tl: Timeline = {
  metric: 'Tilt', unit: 'µm', period: ['2026-11-05T08:00:00', '2026-11-05T09:00:00'], site: 's', equipments: [
    { equip_id: 'EQ10', model: 'M2', models: ['M2'], n_rolls: 1, worst: 5, rolls: [roll('M2')] },
    { equip_id: 'EQ2', model: 'M1', models: ['M1'], n_rolls: 3, worst: null, rolls: [roll('M1'), roll('M1'), roll('M1')] },
    { equip_id: 'EQ1', model: 'M1', models: ['M1', 'M3'], n_rolls: 2, worst: 9, rolls: [roll('M1'), roll('M3')] },
  ],
};
const ids = (o: Parameters<typeof equipOrder>[1]) => equipOrder(tl, o).map((e) => e.equip_id);

describe('② equipment rows', () => {
  it('sorts by name (numeric), worst first (none last) and roll count', () => {
    expect(ids({ q: '', sort: 'name', model: null })).toEqual(['EQ1', 'EQ2', 'EQ10']);
    expect(ids({ q: '', sort: 'bad', model: null })).toEqual(['EQ1', 'EQ10', 'EQ2']);
    expect(ids({ q: '', sort: 'rolls', model: null })).toEqual(['EQ2', 'EQ1', 'EQ10']);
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
