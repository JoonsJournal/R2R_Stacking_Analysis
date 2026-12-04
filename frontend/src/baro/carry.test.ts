// U-181 §2-1 (검토 S7-93b · S7-94): the carried meaning — taken once then empty (the next window gets no old meaning) · dropped
// after TTL · a row head lets it go · the family's evidence tab.
import { afterEach, describe, expect, it } from 'vitest';
import { _reset, carryNow, clearCarry, setCarry, TAB_OF, takeCarry, TTL } from './carry';

const one = { root: 'ds', eq: 'EQ1', model: null, fam: 'cam_noise', tab: 'camera', rolls: ['R1', 'R3'], from: 'map' as const };

describe('carry (U-181 §2-1)', () => {
  afterEach(() => _reset());
  it('taken once, then empty', () => {
    const c = setCarry(one, 1000);
    expect(carryNow(1000 + 5)?.rolls).toEqual(['R1', 'R3']);
    expect(takeCarry(c.id)?.fam).toBe('cam_noise');
    expect(carryNow(1000 + 6)).toBeNull();
    expect(takeCarry(c.id)).toBeNull();
  });
  it('dropped after TTL · a newer one replaces · a row head clears', () => {
    setCarry(one, 1000);
    expect(carryNow(1000 + TTL)).toBeNull();
    const a = setCarry(one, 5000), b = setCarry({ ...one, fam: 'sway', tab: 'sway' }, 5001);
    expect([takeCarry(a.id), carryNow(5002)?.fam]).toEqual([null, 'sway']);
    clearCarry();
    expect(carryNow(5003)).toBeNull();
    expect(b.id).toBeGreaterThan(a.id);
  });
  it('each family has its evidence tab (CauseView TABS) · no tab for "other"', () => {
    expect(TAB_OF).toEqual({ settle: 'position', radius: 'position', sway: 'sway', cam_noise: 'camera', cam_flip: 'camera', cam_step: 'camera', jig: 'jig' });
    expect('other' in TAB_OF).toBe(false);
  });
});
