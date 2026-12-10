import { describe, expect, it } from 'vitest';
import { laterSaid } from './CalcLine';

// 검토 S7-170 §2: [나중에] — the same stamp (version · settings) is not asked again in the session; another stamp is.
// (the unit tests run without a browser — a session store of a Map)
const m = new Map<string, string>();
(globalThis as unknown as { sessionStorage: Pick<Storage, 'getItem' | 'setItem' | 'clear'> }).sessionStorage = {
  getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); }, clear: () => m.clear() };

describe('[나중에] per stamp', () => {
  it('kept for its stamp and data set only', () => {
    sessionStorage.clear();
    expect(laterSaid('D', 'ck|f3#aaa')).toBe(false);
    sessionStorage.setItem('anda.baro.calc.later|D', 'ck|f3#aaa');
    expect(laterSaid('D', 'ck|f3#aaa')).toBe(true);
    expect(laterSaid('D', 'ck|f3#bbb')).toBe(false); // (the settings changed: asked again)
    expect(laterSaid('E', 'ck|f3#aaa')).toBe(false);
    expect(laterSaid('D', undefined)).toBe(false);
  });
});
