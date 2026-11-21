import { beforeEach, describe, expect, it } from 'vitest';
import { recent, visit } from './recent';

const mem = new Map<string, string>();  // (node: a minimal localStorage)
Object.assign(globalThis, { localStorage: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); }, clear: () => mem.clear() } });

describe('S4 최근 본 위치', () => {
  beforeEach(() => localStorage.clear());
  it('keeps the last five, newest first; the same target (a layer apart) moves up, not twice', () => {
    for (let i = 1; i <= 6; i++) visit('bar', `Bar${i}`, `/bar/u/b${i}`);
    expect(recent().map((p) => p.label)).toEqual(['Bar6', 'Bar5', 'Bar4', 'Bar3', 'Bar2']);
    visit('bar', 'Bar3', '/bar/u/b3?layer=40');
    expect(recent().map((p) => p.label)).toEqual(['Bar3', 'Bar6', 'Bar5', 'Bar4', 'Bar2']);
    expect(recent().filter((p) => p.label === 'Bar3')).toHaveLength(1);
  });
});
