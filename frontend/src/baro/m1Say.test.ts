import { describe, expect, it } from 'vitest';
import { orangeCount, rollNames, sayFacts, sayParts, sayText } from './m1Say';

const w = (k: string, v?: Record<string, string | number>) => `${k.split('.').pop()}${v ? `(${Object.values(v).join(',')})` : ''}`;
const side = (grade: string, margin: number, v: number, pct: number) => ({ grade, margin, shape: { twist_um_per_100: v }, pct: { twist_um_per_100: pct } });

describe('m1Say (rc10 판 8 §2-2 — 현장이 읽는 한 줄)', () => {
  it('the orange cells = the matrix gauge ≥ 4 (pct > 60), now · assumed, of the given bars only', () => {
    const pct = { a: [95, 30], b: [61, 61], c: [60, 99], z: [99, 99] } as Record<string, [number | null, number | null]>;
    expect(orangeCount(['a', 'b', 'c', 'x'], pct)).toEqual({ n: 2, m: 2 });
    expect(orangeCount(['x'], pct)).toBeNull();
    expect(orangeCount(['a'], null)).toBeNull();
  });
  it('the rolls by the matrix names — a run, else listed', () => {
    expect(rollNames(['r2', 'r3', 'r4'], ['r1', 'r2', 'r3', 'r4'])).toBe('R02 ~ R04');
    expect(rollNames(['r1', 'r3'], ['r1', 'r2', 'r3'])).toBe('R01 · R03');
    expect(rollNames(['q'], ['r1'])).toBe('');
  });
  it('the grade first when it changes · always ending with the assumption word', () => {
    const x = sayFacts(side('B', 88.04, 5.78, 70), side('A', 91.2, 4.24, 30), { n: 3, m: 0 }, 'R01 ~ R03');
    const p = sayParts(x, 'FP4', 90, w, (k) => k);
    expect(p.map((q) => q.k)).toEqual(['if', 'grade', 'margin', 'ix', 'band', 'check', 'end']);
    expect(p[1]).toEqual({ k: 'grade', text: 'gradeMoved(B,A)', strong: true });
    expect(p[2].text).toBe('margin(88.0,91.2)');
    expect(p[3].text).toBe('ix(twist_um_per_100,lv2,lv1,5.78,4.24)');
    expect(p[4].text).toBe('bandGone(R01 ~ R03,3,0)');
    expect(sayText(p).endsWith(' — end')).toBe(true);
  });
  it('the grade the same: said plainly · no band without the matrix answer', () => {
    const x = sayFacts(side('A', 90.6, 5.78, 95), side('A', 90.6, 5.0, 95), null, '');
    const p = sayParts(x, 'FP3', 180, w, (k) => k);
    expect(x.gradeMoved).toBe(false);
    expect(p[1].text).toBe('gradeSame(A)');
    expect(p.map((q) => q.k)).toEqual(['if', 'grade', 'margin', 'ix', 'check', 'end']);
    expect(p[p.length - 1].text).toBe('end');
  });
});
