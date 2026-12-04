// rc6 걸음 4 (걸음 0 §4-3): the explorer's roll marks — ★ the representative roll · ◆ / ◇ the most different · none for the rest;
// letters (a tooltip says why), read from the kept rep answer only.
import { afterEach, describe, expect, it } from 'vitest';
import { rollMark } from './explorer';
import { _forget, _keep, type RepAnswer } from './rep';
import './terms';

const ANS = { version: 1, groups: {
  'EQ1|M1': { why: null, n_rolls: 4, n_bars: 40, rolls: {}, star: { roll: 'R1', q: 0.93 }, diff: { roll: 'R4', q: 0.41, times: 2.6, mark: '◆' } },
  'EQ2|M1': { why: null, n_rolls: 3, n_bars: 30, rolls: {}, star: { roll: 'R7', q: 0.88 }, diff: { roll: 'R9', q: 0.8, times: 1.4, mark: '◇' } },
} } as unknown as RepAnswer;
const roll = (id: string) => ({ root: 'ds', kind: 'roll', id });

describe('rollMark (rc6 걸음 4)', () => {
  afterEach(() => _forget());
  it('★ · ◆ · ◇ by the kept answer — the words say why; other rolls none', () => {
    _keep('ds', ANS);
    expect(rollMark(roll('EQ1|M1|R1'))).toEqual({ sym: '★', tip: '★ 대표 롤 — 다른 롤들과 모양의 상관 0.93' });
    expect(rollMark(roll('EQ1|M1|R4'))?.sym).toBe('◆');
    expect(rollMark(roll('EQ2|M1|R9'))?.tip).toContain('2 배 아래');
    expect(rollMark(roll('EQ1|M1|R2'))).toBeNull();
    expect(rollMark(roll('EQ5|M1|R1'))).toBeNull();
  });
  it('nothing kept yet: none (asked once — the tree is poked when it comes)', () => {
    expect(rollMark(roll('EQ1|M1|R1'))).toBeNull();
  });
});
