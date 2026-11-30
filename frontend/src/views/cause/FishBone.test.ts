import { describe, expect, it } from 'vitest';
import type { CauseFamily } from '../../api';
import { fishOf } from './FishBone';

// 7단계 차례 4 걸음 4: the fishbone's content — four sides always · candidates on their U-111 middle bones, likeliest first.
describe('fishOf', () => {
  it('sides always four · a candidate on its middle bone · an id the dictionary lacks on 그 밖', () => {
    const c = (id: string, side: string, p: number) => ({ id, side, p, support: ['a'], oppose: [], unknown: [], score: 0, bundles: {}, pct: `${p * 100} %`, range: ['', ''], strength: '' });
    const f = { key: 'k', title: 't', verdict: 'v', undecided: null, sides: { roll: { p: 0.5, pct: '50 %', range: ['30 %', '60 %'] } },
      candidates: [c('R13', 'roll', 0.4), c('R11', 'roll', 0.2), c('E14', 'equip', 0.15), c('X1', 'roll', 0.05)] } as unknown as CauseFamily;
    const s = fishOf(f);
    expect(s.map((x) => x.side)).toEqual(['roll', 'equip', 'camera', 'other']);
    expect(s[0].bones).toEqual([{ bone: '감김 · 롤의 안팎', cands: [f.candidates[0], f.candidates[1]] }]);
    expect(s[1].bones[0].bone).toBe('정지 · 재가동 · 열');
    expect(s[2].bones).toEqual([]);
    expect(s[3].bones[0].cands.map((x) => x.id)).toEqual(['X1']);
  });
});
