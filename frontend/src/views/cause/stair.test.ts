import { describe, expect, it } from 'vitest';
import { stairAxis, stairPts } from './stair';

describe('stair (rc10 #12)', () => {
  it('앞 then a point per bundle (the weight after it)', () => {
    const pts = stairPts({ w0: 0.2, steps: [['주기', 1, 0.4], ['여러 롤', 2, 1.6]] });
    expect(pts.map((p) => [p.label, p.pts, p.w])).toEqual([['앞', null, 0.2], ['주기', 1, 0.4], ['여러 롤', 2, 1.6]]);
  });
  it('the log2 axis in whole steps · never empty', () => {
    expect(stairAxis(stairPts({ w0: 0.2, steps: [['a', 1, 0.4], ['b', 2, 1.6]] }))).toEqual([-3, 1]);
    expect(stairAxis(stairPts({ w0: 0.5, steps: [] }))).toEqual([-2, -1]);
  });
});
