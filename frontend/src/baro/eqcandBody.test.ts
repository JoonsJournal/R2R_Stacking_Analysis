import { describe, expect, it } from 'vitest';
import { badRatioText, forestRows, nextWords, sortRows, type CandRow } from './eqcandBody';
import './terms';

// 7단계 차례 6: 실험 후보 — the words of '다음에 확인할 것' and the column sort (rows without a value stay at the bottom).
const row = (equip: string, effect: number | null, phen = 0): CandRow => ({ equip, rank: effect == null ? null : { cls: '보통', effect, ci_lo: effect - 1, ci_hi: effect + 1, q: 0.1, raw: effect,
  bad_ratio: null, bad_observed: 0, trend: '안정', n_bars: 100, n_rolls: 5 }, phen: phen ? [{ ph: 'settle', v: phen, hit: 1, seen: 5, trend: false }] : [], ph_state: 'ok', read: 5, split: null, next: [] });

describe('실험 후보', () => {
  it('S8-27c ①: the picked item\'s ratio as times, not × 100 %', () => {
    expect(badRatioText(4.35)).toBe('4.35배');
    expect(badRatioText(null)).toBe('–');
  });
  it('the missing facts in words, in their order — the split\'s \'cannot\' left to the line above when the split is weak', () => {
    const n = [{ k: 'sample', bars: 20, rolls: 2, min_bars: 50, min_rolls: 5 }, { k: 'split_cannot', why: 'one_model', more: 3 }, { k: 'trend', dir: '악화' }] as const;
    expect(nextWords([...n], false)).toEqual(['표본 — bar 20 · 롤 2(판정은 bar 50개 · 롤 5개 이상)', '설비 탓 / 모델 탓 — 다른 모델의 롤 3개 더', '언제부터 — 관리도에서 바뀐 때 보기']);
    expect(nextWords([...n], true)).toHaveLength(2);
  });
  it('a column sorts both ways · rows without a value at the bottom · none: the server\'s order', () => {
    const rs = [row('A', -1), row('B', null), row('C', 2), row('D', -3)];
    expect(sortRows(rs, { k: 'effect', dir: 1 }).map((r) => r.equip)).toEqual(['D', 'A', 'C', 'B']);
    expect(sortRows(rs, { k: 'effect', dir: -1 }).map((r) => r.equip)).toEqual(['C', 'A', 'D', 'B']);
    expect(sortRows(rs, null).map((r) => r.equip)).toEqual(['A', 'B', 'C', 'D']);
    expect(sortRows([row('X', 1, 0.2), row('Y', 1), row('Z', 1, 0.5)], { k: 'phen', dir: -1 }).map((r) => r.equip)).toEqual(['Z', 'X', 'Y']);
  });
  it('rc9 §5 the forest: the table\'s effect · interval as they are · largest first · one per equipment · ≤ C and B only from the two cuts', () => {
    const at = (r: CandRow, n: number): CandRow => ({ ...r, rank: r.rank ? { ...r.rank, bad_observed: n } : null });
    const rs = [at(row('A', -1), 4), at(row('B', null), 0), at(row('C', 2), 1), at(row('D', -3), 9), { ...at(row('C', 2), 1), model: 'M2' }];
    const other = [at(row('A', -1), 10), at(row('C', 2), 1), at(row('D', -3), 12)];
    const f = forestRows(rs, other, 'C');
    expect(f.map((x) => x.equip)).toEqual(['C', 'A', 'D']);
    expect(f[1]).toMatchObject({ effect: -1, lo: -2, hi: 0, c: 4, b: 6, n: 100 });
    expect(forestRows(rs, other, 'B')[1]).toMatchObject({ c: 10, b: 0 }); // (cut B: this answer is ≤ B — the other's ≤ C is larger here: B only never under 0)
    expect(forestRows(rs, null, 'C')[0]).toMatchObject({ c: 1, b: null });
  });
});
