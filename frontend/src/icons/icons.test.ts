import { describe, expect, it } from 'vitest';
import icons from './icons.json';

describe('icons.json (시안 3판)', () => {
  const list = Object.entries(icons) as [string, { viewBox: string; body: string }][];
  it('has the 96 drawings, all on the 24 × 24 grid (7단계 차례 0 걸음 5: + 상면 겹침 · 층 상세 · FP 모두 · 결론 — windows that shared one)', () => {
    expect(list.length).toBe(96); // (+ rotl · rotr — 3D 의 ⟲ ⟳, S7-56b §1-1)
    for (const [, v] of list) expect(v.viewBox).toBe('0 0 24 24');
  });
  it('no colour value inside a drawing (lines = currentColor, unit = --d)', () => {
    for (const [k, v] of list) {
      expect(v.body, k).not.toMatch(/#[0-9a-f]{3}|rgb\(|hsl\(|style=/i);
      expect(v.body, k).not.toMatch(/<text|<script|on[a-z]+=/i);
    }
  });
  it('names: analysis a-*, objects o-*, basic actions plain', () => {
    const a = list.filter(([k]) => k.startsWith('a-')).length;
    const o = list.filter(([k]) => k.startsWith('o-')).length;
    expect(a).toBeGreaterThanOrEqual(24);
    expect(o).toBe(6);
  });
});
