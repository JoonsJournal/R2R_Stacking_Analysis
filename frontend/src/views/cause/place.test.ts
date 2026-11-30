import { describe, expect, it } from 'vitest';
import type { Cause, CauseFamily } from '../../api';
import { placeOf } from './place';

// 차례 7 걸음 3: a family's place from the answer as it is (S7_차례7_걸음3_갈래별_자리 — the expected values of that table).
const d = { rolls: [{ roll: 'r1' }, { roll: 'r2' }, { roll: 'r3' }, { roll: 'r4' }], camera: { channels: ['FP1', 'FP2', 'FP3', 'FP4'] } } as unknown as Cause;
const f = (key: string, x: Partial<CauseFamily> = {}) => ({ key, per_roll: [], tests: {}, ...x }) as unknown as CauseFamily;
describe('증거 → 그 자리', () => {
  it('settle · radius · sway · jig: the rolls measured · no camera', () => {
    expect(placeOf(f('settle', { per_roll: [1.2, null, 0.4, null] }), d)).toEqual({ rolls: ['r1', 'r3'], camera: null, why: 'settle' });
  });
  it('cam_flip: the rolls a camera flipped in · its camera and axis as the answer names it', () => {
    expect(placeOf(f('cam_flip', { tests: { relation: ['FP2 X'], rolls: [{ roll: 'r1', flipped: ['FP2 X'] }, { roll: 'r2', flipped: [] }] } }), d)).toEqual({ rolls: ['r1'], camera: 'FP2 X', why: 'flip' });
  });
  it('cam_noise: the loud rolls · the signal T15 → camera j % 4 · axis j // 4', () => {
    expect(placeOf(f('cam_noise', { tests: { T15: 5, rolls: ['r2', 'r4'] } }), d)).toEqual({ rolls: ['r2', 'r4'], camera: 'FP2 Y', why: 'noise' });
  });
  it('cam_step: the two rolls around the step · its camera', () => {
    expect(placeOf(f('cam_step', { tests: { step: { signal: 2, at_roll: 2 } } }), d)).toEqual({ rolls: ['r2', 'r3'], camera: 'FP3 X', why: 'step' });
  });
});
