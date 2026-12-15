import { describe, expect, it } from 'vitest';
import { animDbg, animSafeOn, drawKey, setAnimSafe } from './animSafe';

const mem = new Map<string, string>(); // (node: a minimal localStorage)
Object.assign(globalThis, { localStorage: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); }, removeItem: (k: string) => { mem.delete(k); } } });

// 검토 S8-8 R-5: the address's switches · this PC's safe-mode switch · a draw's key (the same key → nothing drawn)
describe('animSafe', () => {
  it('?animdbg= — the known words only', () => {
    expect([...animDbg('?animdbg=cpu,fps15,bogus, nosend')].sort()).toEqual(['cpu', 'fps15', 'nosend']);
    expect(animDbg('?x=1').size).toBe(0);
    expect(animDbg('').size).toBe(0);
  });
  it('the switch: off at first · on · off again (the key removed)', () => {
    localStorage.removeItem('anda.baro.animSafe');
    expect(animSafeOn()).toBe(false);
    setAnimSafe(true); expect(animSafeOn()).toBe(true);
    setAnimSafe(false); expect(animSafeOn()).toBe(false); expect(localStorage.getItem('anda.baro.animSafe')).toBeNull();
  });
  it('a draw key changes with the place · the size · the view — not below a thousandth of a step', () => {
    const v = { factor: 200, zoom: 1, tx: 0, ty: 0 };
    const k = drawKey(10, 800, 500, v);
    expect(drawKey(10.0001, 800, 500, v)).toBe(k);
    expect(drawKey(10.01, 800, 500, v)).not.toBe(k);
    expect(drawKey(10, 801, 500, v)).not.toBe(k);
    expect(drawKey(10, 800, 500, { ...v, zoom: 1.1 })).not.toBe(k);
    expect(drawKey(10, 800, 500, v, 400, 300)).not.toBe(k);
  });
});
