import { describe, expect, it } from 'vitest';
import { relOrder, whyWords, type RelRow, type RelView } from './relationBody';
import './terms';

// 차례 6: the 한눈표's row order (the whole view's state, then |ρ|) and what a '판단 불가' lacks, in words.
const v = (state: RelView['state'], rho: number | null, why: string | null = null, lo: number | null = null, hi: number | null = null): RelView =>
  ({ state, rho, lo, hi, n: 10, n_eff: 8, q: null, why, dir: null });
const row = (x: string, s: RelView['state'], rho: number | null): RelRow => ({ x, kind: 'num', n: 10, cells: 5, views: { all: v(s, rho), within: v('cannot', null), layers: v('none', 0) }, layers_rho: null, note: null });
describe('관계 보기', () => {
  it('rows: strong → weak → none → cannot, the larger |ρ| first', () => {
    expect(relOrder([row('a', 'none', 0.1), row('b', 'strong', 0.4), row('c', 'cannot', null), row('d', 'strong', -0.7), row('e', 'weak', 0.2)]).map((r) => r.x)).toEqual(['d', 'b', 'e', 'a', 'c']);
  });
  it('the margin\'s parts last, whatever their state (S7-51 §3-1)', () => {
    const part = { ...row('f', 'part', 0.9), part: true };
    expect(relOrder([part, row('a', 'none', 0.1), row('b', 'strong', 0.4)]).map((r) => r.x)).toEqual(['b', 'a', 'f']);
  });
  it('the words of what is missing', () => {
    expect(whyWords(v('cannot', null, 'cells:2/40'))).toBe('롤 3 이상인 칸 2 / 40 — 기간을 넓히세요');
    expect(whyWords(v('cannot', null, 'flag:3/20'))).toBe('있음 3 · 없음 20 롤 — 저마다 5 부터');
    expect(whyWords(v('cannot', null, 'points:5/8'))).toBe('점 5 / 8');
    expect(whyWords(v('cannot', 0.1, null, -0.5, 0.4))).toBe('구간이 넓음(폭 > 0.6) — 없다고 할 수 없음');
  });
});
