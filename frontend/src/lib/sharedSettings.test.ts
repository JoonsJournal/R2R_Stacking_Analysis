// 8단계 §3-3: the shared settings are written through lib/sharedSettings only (asked first) — no other caller of their writes.
import { describe, expect, it } from 'vitest';
import { confirmShared } from './sharedSettings';

const files = import.meta.glob(['/src/**/*.{ts,tsx}', '!/src/**/*.d.ts', '!/src/**/*.test.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe('shared settings — one way to write them', () => {
  it('no caller of the writes outside api.ts and lib/sharedSettings', () => {
    const bad = Object.entries(files).filter(([p]) => !/\/api\.ts$/.test(p) && !/sharedSettings\.tsx$/.test(p))
      .filter(([, src]) => /\b(setDisplaySettings|revertDisplaySettings|setEquipmentSizes|setAccumulate)\(/.test(src)).map(([p]) => p);
    expect(Object.keys(files).length).toBeGreaterThan(100);
    expect(bad).toEqual([]);
  });
  it('a second question ends the first as [그만둠]', async () => {
    const p = confirmShared('a', '1', '2', 'e');
    void confirmShared('b', '1', '2', 'e');
    expect(await p).toBe(false);
  });
});
