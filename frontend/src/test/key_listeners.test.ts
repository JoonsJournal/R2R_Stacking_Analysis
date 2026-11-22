// ARCH_05 6.7 (review S4-5): the frame takes keys in one place and hands them on — no part of the 2판 frame or the
// process side listens for keys on the whole window or page. Allowed: the frame's one place (core/app/FrameApp) and
// the tooltip, which only closes itself on any key (it never takes or stops one).
import { describe, expect, it } from 'vitest';

const files = import.meta.glob(['/src/core/**/*.{ts,tsx}', '/src/baro/**/*.{ts,tsx}', '!/src/**/*.test.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const ALLOW: Record<string, string> = {
  '/src/core/app/keys.ts': "the frame's one place for keys (review S4-14 — moved out of FrameApp)",
  '/src/core/frame/Tip.tsx': 'closes the tooltip on any key — passive, never stops a key',
};

describe('keys: one place (ARCH_05 6.7)', () => {
  it('no window- or page-wide key listener outside the frame\'s one place', () => {
    const hits = Object.entries(files).flatMap(([p, src]) => src.split('\n').map((l, i) => ({ p, i: i + 1, l }))
      .filter((x) => /(window|document)\.addEventListener\(\s*['"]key(down|up|press)['"]/.test(x.l) && !ALLOW[x.p]).map((x) => `${x.p}:${x.i} ${x.l.trim()}`));
    expect(hits).toEqual([]);
  });
  it('Esc is handled in one place — the frame closes what is on top, then lets go one step (ARCH_05 6.7 · slice ③)', () => {
    const hits = Object.entries(files).flatMap(([p, src]) => src.split('\n').map((l, i) => ({ p, i: i + 1, l }))
      .filter((x) => /key\s*===?\s*['"]Escape['"]|case\s+['"]Escape['"]/.test(x.l) && x.p !== '/src/core/app/keys.ts').map((x) => `${x.p}:${x.i} ${x.l.trim()}`));
    expect(hits).toEqual([]);
  });
  it('the scan reads the files (the allowed ones are found)', () => {
    for (const p of Object.keys(ALLOW)) expect(files[p], p).toMatch(/addEventListener\(\s*'keydown'/);
  });
});
