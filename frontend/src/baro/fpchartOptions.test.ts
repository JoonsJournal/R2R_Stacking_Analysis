// 차례 5 (the second exemplar, step 3): ④'s FP 차트's options by whose they are (V070_13c I-1 → the table in
// fpchartOptions.ts) · the shared ones are the FP 연속 차트's very options (one group value · one app value) · its words.
import { describe, expect, it } from 'vitest';
import { hasTerm } from '../core/terms';
import { KINDS } from './kinds';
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
  it('off with its reason until its body comes · one bar at a time (page)', () => {
    expect(fc.off && hasTerm(fc.off)).toBe(true);
    expect([fc.takes.unit, fc.takes.way, fc.takes.max, fc.takes.over]).toEqual(['bar', 'page', 1, 'page']);
  });
  it('every word registered', () => {
    for (const o of fc.options) { expect(hasTerm(o.term)).toBe(true); for (const v of o.values ?? []) expect(hasTerm(v.term)).toBe(true); }
  });
});
