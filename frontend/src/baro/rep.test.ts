import { afterEach, describe, expect, it } from 'vitest';
import { _forget, _keep, REP, repFill, repOf, repWhose, type RepAnswer } from './rep';

const bar = (uid: string, r = 0.93) => ({ uid, label: uid.split('|')[3], r, n_cand: 12, weak: r < 0.8 });
const ANS: RepAnswer = { version: 1, groups: {
  'EQ1|M1': { why: null, n_rolls: 4, n_bars: 40, bar: bar('EQ1|M1|t|Bar3|S1'), rolls: { R1: { q: 0.9, n: 10, bar: bar('EQ1|M1|t|Bar7|S1', 0.88) }, R2: { q: 0.4, n: 3, why: 'few' } } },
  'EQ2|M1': { why: 'split', n_rolls: 5, n_bars: 50, rolls: {} },
  'EQ3|M1': { why: null, n_rolls: 3, n_bars: 30, bar: bar('EQ3|M1|t|Bar1|S1'), rolls: {} }, 'EQ3|M2': { why: 'few', n_rolls: 1, n_bars: 8, rolls: {} } } };
const ref = (kind: string, id: string) => ({ root: 'ds', kind, id });

describe('repOf (rc6 걸음 2 · 걸음 0 §4-2)', () => {
  afterEach(() => { _forget(); REP.on = true; }); // (the switch back as the rc6 branch has it)
  it('a model → its representative · a roll → its own · a bar → itself (none)', () => {
    const m = repOf(ANS, ref('product', 'EQ1|M1'));
    expect('ref' in m && m.ref).toEqual({ root: 'ds', kind: 'bar', id: 'EQ1|M1|t|Bar3|S1' });
    const r = repOf(ANS, ref('roll', 'EQ1|M1|R1'));
    expect('ref' in r && r.of).toBe('roll');
    expect(repOf(ANS, ref('roll', 'EQ1|M1|R2'))).toEqual({ why: 'few', group: 'EQ1|M1' });
    expect(repOf(ANS, ref('bar', 'x'))).toEqual({ why: 'bar' });
  });
  it('an equipment of one model → that model · of two → none · split → its reason · not read → missing', () => {
    expect('ref' in repOf(ANS, ref('eq', 'EQ1'))).toBe(true);
    expect(repOf(ANS, ref('eq', 'EQ3'))).toEqual({ why: 'many' });
    expect(repOf(ANS, ref('product', 'EQ2|M1'))).toEqual({ why: 'split', group: 'EQ2|M1' });
    expect(repOf(null, ref('product', 'EQ1|M1'))).toEqual({ why: 'missing' });
  });
  it('the switch off (rc5 as merged): the filler gives nothing', () => {
    _keep('ds', ANS);
    REP.on = false;
    expect(repFill(ref('product', 'EQ1|M1'), 'bar')).toBeNull();
  });
  it('a bar → what it is the representative of (걸음 2 뒤 절반: the head line)', () => {
    expect(repWhose(ANS, 'EQ1|M1|t|Bar3|S1')).toMatchObject({ group: 'EQ1|M1', of: 'model' });
    expect(repWhose(ANS, 'EQ1|M1|t|Bar7|S1')).toMatchObject({ group: 'EQ1|M1', of: 'roll', roll: 'R1' });
    expect(repWhose(ANS, 'EQ1|M1|t|Bar9|S1')).toBeNull();
    expect(repWhose(null, 'x')).toBeNull();
  });
  it('the filler: Bar windows only · reads what is kept', () => {
    _keep('ds', ANS);
    REP.on = true;
    expect(repFill(ref('product', 'EQ1|M1'), 'bar')?.id).toBe('EQ1|M1|t|Bar3|S1');
    expect(repFill(ref('product', 'EQ1|M1'), 'roll')).toBeNull();
    expect(repFill(ref('product', 'EQ2|M1'), 'bar')).toBeNull();
  });
});
