import { beforeEach, describe, expect, it } from 'vitest';
import { decodePick, encodePick, lastPick, pickForSidebar, pickGroups, rollHref, saveLastPick } from './pick';

const a = { equip: 'EQ1', product: 'M1', roll: 'R01@20261105T0800' };
const b = { equip: 'EQ1', product: 'M1', roll: 'R02@20261105T0900' };
const c = { equip: 'EQ2', product: 'M2', roll: 'R07@20261105T0800' };

describe('roll pick', () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    globalThis.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); },
      removeItem: (k: string) => { m.delete(k); }, clear: () => m.clear(), key: () => null, length: 0 } as Storage;
  });
  it('round-trips through the URL text', () => {
    expect(decodePick(encodePick([a, b, c]))).toEqual([a, b, c]);
    expect(decodePick('broken,EQ1~M1')).toEqual([]);
  });
  it('one equipment · model opens its matrix with only those rolls; several open sections', () => {
    expect(pickGroups([a, c, b])).toEqual([{ equip: 'EQ1', product: 'M1', rolls: [a.roll, b.roll] }, { equip: 'EQ2', product: 'M2', rolls: [c.roll] }]);
    const one = new URL(`http://x${rollHref([a, b])}`);
    expect(one.pathname).toBe('/roll/EQ1');
    expect(one.searchParams.get('only')).toBe(`${a.roll},${b.roll}`);
    expect(one.searchParams.get('rolls')).toBe(`${a.roll},${b.roll}`);
    const many = new URL(`http://x${rollHref([a, b, c])}`);
    expect(decodePick(many.searchParams.get('pick'))).toEqual([a, b, c]);
    expect(rollHref([])).toBeNull();
  });
  it('the sidebar opens the current pick, else the last one of the dataset', () => {
    saveLastPick('ds1', [a, b]);
    saveLastPick('ds1', []); // clearing the pick keeps the last one
    expect(lastPick('ds1')).toEqual([a, b]);
    expect(pickForSidebar('ds1', { dataset: 'ds1', items: [c] })).toEqual([c]);
    expect(pickForSidebar('ds1', { dataset: 'ds1', items: [] })).toEqual([a, b]);
    expect(pickForSidebar('ds1', { dataset: 'other', items: [c] })).toEqual([a, b]);
    expect(pickForSidebar('ds2', null)).toEqual([]);
  });
});
