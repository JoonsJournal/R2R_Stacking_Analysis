// 넘김 꼴: taken once by a window of the named kinds within TTL · not by another kind · gone after TTL · the metric names mapped.
import { beforeEach, describe, expect, it } from 'vitest';
import { _resetOptCarry, MATRIX_METRIC, optCarryNow, setOptCarry, takeOptCarry } from './optCarry';

describe('optCarry', () => {
  beforeEach(() => _resetOptCarry());
  it('one window of the kinds named takes it once · another kind does not', () => {
    setOptCarry({ kinds: ['rollmatrix'], opts: { metric: 'r_le_c' }, from: '관리도', what: 'C 이하' }, 1000);
    expect(takeOptCarry('rollheat', 2000)).toBeNull();
    expect(takeOptCarry('rollmatrix', 2000)?.opts).toEqual({ metric: 'r_le_c' });
    expect(takeOptCarry('rollmatrix', 2000)).toBeNull();
  });
  it('after TTL it is gone', () => {
    setOptCarry({ kinds: ['rollmatrix'], opts: {}, from: 'x', what: '' }, 0);
    expect(optCarryNow(20_000)).toBeNull();
  });
  it('the equipment windows\' metrics → the matrix\'s', () => {
    expect([MATRIX_METRIC.le_c, MATRIX_METRIC.score, MATRIX_METRIC.tilt_x_um_per_layer, MATRIX_METRIC.Bow]).toEqual(['r_le_c', 'quality_score', 'Tilt_MD', 'Bow']);
  });
});
