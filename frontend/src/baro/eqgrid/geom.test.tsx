// 7단계 차례 1 걸음 3-2 — the grid's geometry (S7_차례1_걸음3_걸음0 §2 · §3): square cells clamped to 4 ~ 48 px and zoomed
// together · the cell under a point · a drag's region and its lines · the states' counts (the canvas's data-*) · the arrow
// keys inside the grid · the scale's top (a floor so a lone 3 % is not the darkest) — and the grid's markup says them.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BAND_W, cellAt, cellPx, counts, inRegion, MAX_K, MAX_KX, MIN_K, NAME_W, HEAD_H, region, regionLines, scaleTop, step } from './geom';
import { EqGrid } from './EqGrid';
import { VIEW0 } from './order';
import type { GridData } from './types';

const D: GridData = {
  rows: [{ id: 'EQ02' }, { id: 'EQ01' }, { id: 'EQ03' }],
  cols: [{ id: 'M01' }, { id: 'M02' }],
  cells: {
    'EQ01|M01': { state: 'some', n: 12, seen: 12, hit: 6, v: 0.5 },
    'EQ01|M02': { state: 'short', n: 2, seen: 2, hit: 1 },
    'EQ02|M01': { state: 'zero', n: 8, seen: 8, hit: 0, v: 0 },
    'EQ02|M02': { state: 'some', n: 4, seen: 4, hit: 1, v: 0.25, trend: true },
    'EQ03|M01': { state: 'pending', n: 5 },
  },
};

describe('the grid geometry', () => {
  it('fit: columns fill the width, rows the height (not square — 7 × 149 is no sliver) · clamped · zoomed both ways together', () => {
    expect(cellPx(NAME_W + 4 + 200, HEAD_H + 4 + 100, 10, 10)).toEqual({ kx: 20, ky: 10 });
    expect(cellPx(NAME_W + 4 + 1400, HEAD_H + 4 + 745, 149, 7)).toEqual({ kx: MAX_KX, ky: 5 }); // (map A at 1920 — columns widen to 160 · S7-30 §2 ①)
    expect(cellPx(NAME_W + 4 + 700 + BAND_W, HEAD_H + 4 + 745, 149, 7, 1, BAND_W)).toEqual({ kx: 100, ky: 5 }); // (the row band's room kept)
    expect(cellPx(5000, 5000, 2, 2)).toEqual({ kx: MAX_KX, ky: MAX_K });
    expect(cellPx(300, 200, 500, 500)).toEqual({ kx: MIN_K, ky: MIN_K });
    expect(cellPx(NAME_W + 4 + 200, HEAD_H + 4 + 100, 10, 10, 2)).toEqual({ kx: 40, ky: 20 }); // (the shape kept)
    expect(cellPx(NAME_W + 4 + 200, HEAD_H + 4 + 100, 10, 10, 0.5)).toEqual({ kx: 20, ky: 10 }); // (never under fit)
  });
  it('the cell under a point · a region and its lines', () => {
    const k = { kx: 10, ky: 10 };
    expect(cellAt(25, 5, k, 3, 2)).toBeNull(); // (column 2 of 2 — outside)
    expect(cellAt(15, 25, k, 3, 2)).toEqual({ i: 2, j: 1 });
    expect(cellAt(-1, 5, k, 3, 2)).toBeNull();
    expect(cellAt(45, 7, { kx: 48, ky: 5 }, 3, 2)).toEqual({ i: 1, j: 0 }); // (wide · low cells)
    const r = region({ i: 2, j: 1 }, { i: 0, j: 0 });
    expect(r).toEqual({ i0: 0, i1: 2, j0: 0, j1: 1 });
    expect(inRegion(r, { i: 1, j: 1 })).toBe(true);
    expect(inRegion(region({ i: 0, j: 0 }, { i: 1, j: 0 }), { i: 1, j: 1 })).toBe(false);
    expect(regionLines(D.rows, D.cols, { i0: 1, i1: 2, j0: 1, j1: 1 })).toEqual({ rows: ['EQ01', 'EQ03'], cols: ['M02'] });
  });
  it('the states counted over the drawn lines · the arrow keys stay inside', () => {
    expect(counts(D, D.rows, D.cols)).toEqual({ none: 1, pending: 1, short: 1, zero: 1, some: 2, trend: 1 });
    expect(counts(D, [D.rows[1]], D.cols)).toEqual({ none: 0, pending: 0, short: 1, zero: 0, some: 1, trend: 0 });
    expect(step(null, 'ArrowDown', 3, 2)).toEqual({ i: 1, j: 0 });
    expect(step({ i: 2, j: 1 }, 'ArrowDown', 3, 2)).toEqual({ i: 2, j: 1 });
    expect(step({ i: 0, j: 0 }, 'ArrowLeft', 3, 2)).toEqual({ i: 0, j: 0 });
    expect(step({ i: 0, j: 0 }, 'ArrowRight', 3, 2)).toEqual({ i: 0, j: 1 });
    expect(step({ i: 1, j: 1 }, 'a', 3, 2)).toEqual({ i: 1, j: 1 });
    expect(step(null, 'ArrowDown', 0, 2)).toBeNull();
  });
  it('the scale top: the largest share drawn, never under the floor', () => {
    expect(scaleTop(D, D.rows, D.cols)).toBe(0.5);
    expect(scaleTop(D, [D.rows[0]], D.cols)).toBe(0.25);
    expect(scaleTop(D, [D.rows[2]], D.cols)).toBe(0.1); // (only a pending cell — the floor)
  });
});

describe('the grid markup (what eqgrid_check reads)', () => {
  it('rows · cols in the view\'s order · the states\' counts · not ready before it is drawn', () => {
    const html = renderToStaticMarkup(<EqGrid data={D} view={VIEW0} picked={{ rows: ['EQ01'] }} label="설비 × 현상" />);
    expect(html).toContain('data-testid="eqgrid"');
    expect(html).toContain('data-rows="3"');
    expect(html).toContain('data-cols="2"');
    expect(html).toContain('data-first-row="EQ01"'); // (VIEW0: by name)
    expect(html).toContain('data-picked="1"');
    expect(html).toContain('data-ready="0"');
    const states = JSON.parse(/data-states="([^"]*)"/.exec(html)![1].replace(/&quot;/g, '"'));
    expect(states).toEqual({ none: 1, pending: 1, short: 1, zero: 1, some: 2, trend: 1 });
    expect(html).toContain('aria-label="설비 × 현상"');
  });
  it('hiding the empty: a row with only none cells is not drawn', () => {
    const d: GridData = { ...D, rows: [...D.rows, { id: 'EQ09' }] };
    expect(renderToStaticMarkup(<EqGrid data={d} view={VIEW0} />)).toContain('data-rows="3"');
    expect(renderToStaticMarkup(<EqGrid data={d} view={{ ...VIEW0, hideEmpty: false }} />)).toContain('data-rows="4"');
  });
});
