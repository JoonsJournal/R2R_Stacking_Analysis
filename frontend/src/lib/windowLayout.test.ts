// RC6 7-4 창 배치: what a separate window keeps, the two named layouts, reopening and a blocked popup counted.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openLayout, remembered, saveSlot, slotName } from './windowLayout';

// (the unit tests run without a browser: an in-memory storage and a window with only open)
const mem = new Map<string, string>();
const put = (o: Record<string, unknown>) => mem.set('r2r.layout.now', JSON.stringify(o));
let open = vi.fn();

describe('window layout (MULTIWINDOW 7)', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } });
    open = vi.fn();
    vi.stubGlobal('window', { open });
  });
  afterEach(() => { mem.clear(); vi.unstubAllGlobals(); });
  it('keeps two named layouts and opens the remembered windows at their place and size', () => {
    put({ 'r2r-anim': { name: 'r2r-anim', url: '/roll-anim?eq=E', x: 1930, y: 40, w: 1100, h: 980, at: 2 }, 'r2r-fprun': { name: 'r2r-fprun', url: '/roll-fp?eq=E', x: 10, y: 20, w: 1500, h: 900, at: 1 } });
    expect(remembered().map((p) => p.name)).toEqual(['r2r-fprun', 'r2r-anim']); // (in the order they were seen)
    expect(saveSlot(1, '모니터 2대')).toBe(2);
    expect(slotName(1)).toBe('모니터 2대');
    open.mockImplementation(() => ({ moveTo: () => {}, resizeTo: () => {} }));
    expect(openLayout(1)).toEqual({ opened: 2, blocked: 0, total: 2 });
    expect(open.mock.calls[1][2]).toContain('left=1930');
    expect(open.mock.calls[1][2]).toContain('width=1100');
  });
  it('counts the windows the browser blocked', () => {
    put({ a: { name: 'r2r-a', url: '/x', x: 0, y: 0, w: 10, h: 10, at: 1 } });
    open.mockImplementation(() => null);
    expect(openLayout()).toEqual({ opened: 0, blocked: 1, total: 1 });
  });
});
