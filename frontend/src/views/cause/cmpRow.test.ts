import { describe, expect, it } from 'vitest';
import { modelOf, radiusGain, sinePath, swayScale, wayArrow } from './cmpRow';

describe('cmpRow (걸음 0 견줌줄 §1 · §2)', () => {
  it('sway: the row spans 3 × this period (12 ~ 400 layers) · ± 2 × its amplitude', () => {
    expect(swayScale({ eq: 'E', product: 'M', n_hit: 6, n_seen: 9, period: 38, amp: 2.1 })).toEqual({ span: 114, amp: 4.2 });
    expect(swayScale({ eq: 'E', product: 'M', n_hit: 1, n_seen: 1, period: 3, amp: 1 })?.span).toBe(12);
    expect(swayScale({ eq: 'E', product: 'M', n_hit: 1, n_seen: 1, period: 200, amp: 1 })?.span).toBe(400);
    expect(swayScale({ eq: 'E', product: 'M', n_hit: 0, n_seen: 1, period: null, amp: null })).toBeNull();
  });
  it('a sine over the span · clipped and marked when it is taller than the row', () => {
    const a = sinePath(38, 2.1, 114, 4.2), b = sinePath(24, 9, 114, 4.2);
    expect(a.over).toBe(false);
    expect(b.over).toBe(true);
    expect(a.d.startsWith('M0.0,')).toBe(true);
  });
  it('radius: one gain for the row — the largest |dx| · |dy| is a quarter of the square', () => {
    const g = radiusGain([{ eq: 'A', product: 'M', n_hit: 5, n_seen: 7, dx: 16.8, dy: -9.2 }, { eq: 'B', product: 'M', n_hit: 2, n_seen: 3, dx: -4, dy: 20 }], 40);
    expect(g).toBeCloseTo(10 / 20);
    expect(radiusGain([], 40)).toBe(1);
  });
  it('the way arrows · the model in view (the most common)', () => {
    expect([wayArrow('usual'), wayArrow('reverse'), wayArrow('none'), wayArrow(null)]).toEqual(['↖', '↘', '—', '—']);
    expect(modelOf([{ model: 'M1' }, { model: 'M2' }, { model: 'M2' }, { model: null }])).toBe('M2');
    expect(modelOf([])).toBeNull();
  });
});
