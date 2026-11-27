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

describe('the stall says what the stage is doing (FEEDBACK_1127 F10 (나))', () => {
  it('DB 응답 대기 중 only while the DB is asked', async () => {
    const { stallWord } = await import('./stall');
    for (const s of ['connect', 'preview', 'fetch']) expect(stallWord(s)).toBe('DB 응답 대기 중');
    for (const s of ['dedup', 'normalize', 'compute', 'group', 'save', 'prepare', 'done', null]) expect(stallWord(s)).not.toContain('DB');
    expect(stallWord('save')).toBe('저장 중');
    const { cancelWord } = await import('./stall');
    expect(cancelWord('fetch')).toBe('DB 조회를 멈추는 중');
    for (const s of ['dedup', 'group', 'save', 'prepare', 'compute']) expect(cancelWord(s)).not.toContain('DB');
  });
});
