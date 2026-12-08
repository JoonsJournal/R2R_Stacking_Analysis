// The FP run chart's registration against its table (UI_05 1장 — stage 4 steps 0 ~ 3): 27 rows by whose they are
// (window 9 · kind 11 · group 4 · app 3 — U-10's row height in the app's), what the computation reads (`calc`), the
// one reset on another target, rc8's first values, every word registered (the kinds' check runs on import).
import { describe, expect, it } from 'vitest';
import { KINDS } from './kinds';
import { FPRUN_ROWS, parseStitch } from './fprunOptions';

const fp = KINDS.get('fprun')!;
const by = (s: string) => fp.options.filter((o) => o.scope === s).map((o) => o.key);

describe('fprun options (UI_05)', () => {
  it('whose they are — UI_05\'s rows (the rows split into options are named)', () => {
    expect(by('window')).toEqual(['value', 'ng', 'xmode', 'stitch', 'rows', 'part', 'shown', 'comps', 'two', 'others', 'flip']); // (U-183 B: the other three's median · 뒤집어 보기)
    expect(by('kind').filter((k) => !k.startsWith('rt.') && k !== 'dummyEst').length + 1).toBe(FPRUN_ROWS.kind); // (#24 rt.band · rt.reset · rt.out = one row · U-136's dummyRec · dummyEst = one row)
    expect(by('group')).toEqual(['parity', 'paritySplit', 'axisMode', 'rtOut', 'rtPick']); // (#22 · 23 = rtOut + rtPick — one row)
    expect(by('app')).toEqual(['fpMark', 'fpJoinAll', 'lineRowH']); // (U-10: the line charts' one row height — the app's)
    expect(FPRUN_ROWS.window + FPRUN_ROWS.kind + FPRUN_ROWS.group + FPRUN_ROWS.app).toBe(32); // (UI_05's 27 + U-136 + U-130 + U-141 ②'s two + 7-나 R4)
  });
  it('what the computation reads (UI_05 ① 5): value · NG · stitch · rows · part · ma · limits · segments · parity · the analysis condition', () => {
    expect(fp.options.filter((o) => o.calc).map((o) => o.key).sort()).toEqual(['camsegs', 'dummyEst', 'dummyRec', 'lim', 'ma', 'ng', 'parity', 'part', 'rows', 'rtOut', 'rtPick', 'stitch', 'value'].sort() /* (U-136: the dummy layers' columns are the server's) */);
  });
  it('only "these bars only · without" resets on another target (UI_05 1.3)', () => {
    expect(fp.options.filter((o) => o.onTarget === 'reset').map((o) => o.key)).toEqual(['rtPick']);
  });
  it('rc8\'s first values', () => {
    const first = Object.fromEntries(fp.options.map((o) => [o.key, o.initial]));
    expect(first).toMatchObject({ value: 'actual', ng: true, stitch: null, rows: 'cams', part: 'all', ma: 31, maOn: true, datumOn: true, band: true, lim: false, parity: 'all', lineRowH: 140, fpMark: 'dot' });
  });
  it('the three rc8 took from the server\'s settings are the shipped settings\' (tool · auto fit · same scale)', async () => {
    // (step 4: the first table had auto fit off — rc8's settings ship it on; read from the server in step 7)
    const fs = (await import(/* @vite-ignore */ 'node:fs' as string)) as { readFileSync: (p: string, e: string) => string };
    const cwd = (globalThis as { process?: { cwd: () => string } }).process?.cwd() ?? '.';
    const it = JSON.parse(fs.readFileSync(`${cwd}/../backend/app/display.json`, 'utf-8')).interaction;
    const first = Object.fromEntries(fp.options.map((o) => [o.key, o.initial]));
    expect({ tool: first.tool, autoFit: first.autoFit, common: first.common }).toEqual({ tool: it.default_tool, autoFit: it.auto_value_fit, common: it.equal_scale });
  });
  it('step 7: the three rc8 took from the server\'s settings follow them once read (as rc8 — not only the shipped ones)', async () => {
    const { setAppSettings } = await import('../lib/appSettings');
    setAppSettings({ interaction: { default_tool: 'pan', auto_value_fit: false, equal_scale: true } } as never);
    const of = (k: string) => fp.options.find((o) => o.key === k)!.firstFrom?.();
    expect([of('tool'), of('autoFit'), of('common')]).toEqual(['pan', false, true]);
  });
});

describe('이어 보기 as written (review S4-50 — the detail pane\'s field)', () => {
  it('layers · % · the last N layers — kept in the chart\'s form', () => {
    expect(['1-20', '1~20', '10 - 30%', 'e5'].map((x) => parseStitch(x))).toEqual([{ v: '1-20' }, { v: '1-20' }, { v: '10-30%' }, { v: 'e5' }]);
  });
  it('not a value it takes: why', () => {
    expect(['20-1', '10-130%', 'x', 'e0', ''].map((x) => 'why' in parseStitch(x))).toEqual([true, true, true, true, true]);
  });
});
