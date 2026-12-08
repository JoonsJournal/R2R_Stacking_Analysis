// Step 4 (ARCH_05 6.9 ① ②): every option the chart reads through the window (rc8's `RollFpRun` — its `useWinOpt` /
// `useWinOptOr` keys) goes to a registered option or is one of the body's own values — none is read from nowhere; every
// registered option the chart can draw with has a key; a resolve gives the window's rolls, data set and marked bar.
import { describe, expect, it } from 'vitest';
import { FPRUN_OPTIONS } from './fprunOptions';
import { FPRUN_KEYS, FPRUN_LOCAL, FPRUN_RT, rollsOf } from './fprunRolls';
import type { Resolved } from '../core/targets/types';

async function chartSource(): Promise<string> {
  const fs = (await import(/* @vite-ignore */ 'node:fs' as string)) as { readFileSync: (p: string, e: string) => string };
  const cwd = (globalThis as { process?: { cwd: () => string } }).process?.cwd() ?? '.';
  return fs.readFileSync(`${cwd}/src/views/roll/RollFpRun.tsx`, 'utf-8');
}

describe('the FP 연속 차트 window gives the chart its options (step 4)', () => {
  it('every key the chart reads is an option, the analyzer\'s rows, or the body\'s own', async () => {
    const src = await chartSource();
    const keys = [...src.matchAll(/useWinOpt(?:<.*?>)?\('roll', '([^']+)'/g), ...src.matchAll(/useWinOptOr\('([^']+)'/g)].map((m) => m[1]);
    expect(keys.length).toBe(30); // (U-183 B's fprun.others · fprun.flip + the 21 of UI_05 5 + the moving average's layers + the row height + U-136's fprun.dummy + S5-20's fprun.bound + U-130's fprun.pauses + U-141 ②'s fprun.grid · fprun.gridStep)
    const registered = new Set(FPRUN_OPTIONS.map((o) => o.key));
    for (const k of keys) {
      const ok = (FPRUN_KEYS[k] && registered.has(FPRUN_KEYS[k])) || k === 'fprun.rt' || k === 'fprun.dummy' || k === 'fprun.bound' || FPRUN_LOCAL.includes(k);
      expect(ok, k).toBe(true);
    }
    expect(Object.values(FPRUN_RT).every((k) => registered.has(k))).toBe(true);
  });
  it('the options the chart draws with all have a key (the group\'s · the app\'s through the view)', () => {
    const viaKeys = new Set([...Object.values(FPRUN_KEYS), ...Object.values(FPRUN_RT)]);
    const viaView = new Set(['parity', 'paritySplit', 'axisMode', 'fpMark', 'fpJoinAll']);
    const later = new Set(['rtOut', 'rtPick', 'dummyRec', 'dummyEst', 'phSpan']); // (+ phSpan: read by the window's body — it gives the chart the band or none, 7-나 R4)
    // (the analysis condition — asked with the diagnosis, step 7 · U-136's two — one key 'fprun.dummy', the body's dummyOf)
    const missing = FPRUN_OPTIONS.map((o) => o.key).filter((k) => !viaKeys.has(k) && !viaView.has(k) && !later.has(k));
    expect(missing).toEqual([]);
  });
  it('a resolve → the rolls (tree order), their data set and the bar marked', () => {
    const roll = (r: string) => ({ ref: { root: 'ds1', kind: 'roll', id: `EQ001|CM03|${r}` }, marks: [], from: [] });
    const r = { units: [roll('R1@a'), { ...roll('R2@b'), marks: [{ root: 'ds1', kind: 'bar', id: 'EQ001|CM03|R2@b|Bar3|S1' }] }] } as unknown as Resolved;
    expect(rollsOf(r)).toEqual({ dataset: 'ds1', eq: 'EQ001', product: 'CM03', rolls: ['R1@a', 'R2@b'], bar: 'EQ001|CM03|R2@b|Bar3|S1' });
    expect(rollsOf({ units: [] } as unknown as Resolved)).toMatchObject({ rolls: [], dataset: null });
  });
});
