import { describe, expect, it } from 'vitest';
import { KINDS } from './kinds';
import './terms';

// REVIEW_G6 (받음 — 2026-11-29): the 6단계 Bar analysis windows are on in rc3 — a build given out opens them here (not the old
// frame's Bar screen); 옛 틀로 stays (toOld) for the old screen.
const BAR = ['bar3d', 'barindex', 'barlayer', 'barconcl', 'barcause', 'barprof', 'baroverlap', 'barfpall'];

describe('6단계 켬 (G6)', () => {
  it.each(BAR)('%s: on the Bar 분석 tab · done · 옛 틀로 kept', (id) => {
    const k = KINDS.get(id)!;
    expect([k.ribbon?.[0].tab, k.off, k.done, typeof k.toOld]).toEqual(['tab.bar', undefined, true, 'function']);
  });
  it('the FP 차트 (4단계 — done before) too: the nine windows of G6', () => {
    expect([...BAR, 'fpchart'].filter((id) => KINDS.get(id)?.done).length).toBe(9);
  });
});
