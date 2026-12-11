// 차례 5 (the second exemplar, step 3): ④'s FP 차트's options by whose they are (V070_13c I-1 → the table in
// fpchartOptions.ts) · the shared ones are the FP 연속 차트's very options (one group value · one app value) · its words.
import { describe, expect, it } from 'vitest';
import { hasTerm } from '../core/terms';
import { KINDS } from './kinds';
import { notMoved, unfinishedOf } from './ribbon';
import { FPCHART_ROWS } from './fpchartOptions';

const fc = KINDS.get('fpchart')!, fr = KINDS.get('fprun')!;
const by = (s: string) => fc.options.filter((o) => o.scope === s).map((o) => o.key);

describe('fpchart options (차례 5 step 3)', () => {
  it('by whose they are — the table\'s rows', () => {
    expect([by('window').length, by('kind').length, by('group').length, by('app').length]).toEqual([FPCHART_ROWS.window, FPCHART_ROWS.kind, FPCHART_ROWS.group, FPCHART_ROWS.app]);
    expect(by('window')).toEqual(['value', 'cam', 'link3d']);
  });
  it('the group\'s and the app\'s are the FP 연속 차트\'s own options (the same key · the same values — one value for both kinds)', () => {
    for (const k of ['parity', 'fpMark', 'fpJoinAll']) expect(fc.options.find((o) => o.key === k)).toBe(fr.options.find((o) => o.key === k));
  });
  it('on since its body came (step 4) · one bar at a time (page)', () => {
    expect(fc.off).toBeUndefined();
    expect([fc.takes.unit, fc.takes.way, fc.takes.max, fc.takes.over]).toEqual(['bar', 'page', 1, 'page']);
  });
  it('every word registered', () => {
    for (const o of fc.options) { expect(hasTerm(o.term)).toBe(true); for (const v of o.values ?? []) expect(hasTerm(v.term)).toBe(true); }
  });
});

describe('step 15 — what is not moved yet (ARCH_07 6.2 · C-18)', () => {
  it('the FP 연속 차트 and the FP 차트 are done (off the list — 5단계 차례 1 걸음 15) · neither goes to the old frame', () => {
    const list = notMoved(KINDS.list);
    expect(list).not.toContain(KINDS.get('fpchart')!.term);
    expect(list).not.toContain(KINDS.get('fprun')!.term);
    expect([KINDS.get('fpchart')!.done, KINDS.get('fpchart')!.toOld]).toEqual([true, undefined]);
    expect(list.length).toBeGreaterThan(5); // (the ribbon's analyses that go to the old frame, too — 8단계 took four off: DB 연결 · 파일 열기 · 데이터 세트 · 조정 요약)
  });
});

describe('S4-65 — `?unfinished` only in a work build', () => {
  it('a build given out ignores it · a work build needs it · the development server always', () => {
    expect(unfinishedOf({ dev: false, work: false }, '?shell=v07&unfinished=1')).toBe(false);
    expect(unfinishedOf({ dev: false, work: true }, '?shell=v07')).toBe(false);
    expect(unfinishedOf({ dev: false, work: true }, '?shell=v07&unfinished=1')).toBe(true);
    expect(unfinishedOf({ dev: true, work: false }, '')).toBe(true);
  });
});
