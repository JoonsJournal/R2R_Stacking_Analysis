import { describe, expect, it } from 'vitest';
import { stalledFor } from './stall';

describe('DB 응답 대기 중 tracker', () => {
  it('keeps the first time a value was seen; a new value restarts it', () => {
    let m = stalledFor(null, 'fetch|10', 1000);
    m = stalledFor(m, 'fetch|10', 9000);
    expect(m.since).toBe(1000);
    m = stalledFor(m, 'fetch|11', 12000);
    expect(m).toEqual({ value: 'fetch|11', since: 12000 });
  });
});
