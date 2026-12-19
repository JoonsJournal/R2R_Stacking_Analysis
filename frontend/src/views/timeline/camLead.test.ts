import { describe, expect, it } from 'vitest';
import { leadRows } from './camLead';

describe('leadRows (rc10 N1)', () => {
  it('both bars on one 0 ~ 100 % scale · the top camera marked · order kept', () => {
    const r = leadRows([{ cam: 'FP1', lead: 3, lead_share: 0.02, events: 4, event_share: 0.1 },
      { cam: 'FP4', lead: 1, lead_share: 0.0067, events: 21, event_share: 0.525 }], 'FP1', 200);
    expect(r.map((x) => x.cam)).toEqual(['FP1', 'FP4']);
    expect(r[0].lw).toBeCloseTo(4, 6); expect(r[1].ew).toBeCloseTo(105, 6);
    expect(r.map((x) => x.top)).toEqual([true, false]);
  });
  it('a missing share draws nothing · no cams → no rows', () => {
    expect(leadRows([{ cam: 'FP2', lead: 0, lead_share: null, events: 0, event_share: null }], null, 100)[0]).toMatchObject({ lw: 0, ew: 0, top: false });
    expect(leadRows(null, 'FP1', 100)).toEqual([]);
  });
});
