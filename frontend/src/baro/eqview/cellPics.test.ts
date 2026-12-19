import { describe, expect, it } from 'vitest';
import { cellGauge, rollMark } from './cellPics';

describe('cellPics (rc10 N4)', () => {
  it('fill = v · whisker = lo ~ hi on the same track', () => {
    expect(cellGauge({ v: 0.25, lo: 0.1, hi: 0.5 }, 160)).toEqual({ fill: 40, x1: 16, x2: 80 });
    expect(cellGauge({ v: 0, lo: null, hi: 0.3 }, 100)).toEqual({ fill: 0, x1: null, x2: null });
    expect(cellGauge(null, 100)).toEqual({ fill: 0, x1: null, x2: null });
  });
  it("a roll's mark — the card's words' order (read → seen → hit)", () => {
    expect([{ read: false, seen: true, hit: true }, { read: true, seen: false, hit: false }, { read: true, seen: true, hit: true }, { read: true, seen: true, hit: false }].map(rollMark))
      .toEqual(['pending', 'unseen', 'hit', 'none']);
  });
});
