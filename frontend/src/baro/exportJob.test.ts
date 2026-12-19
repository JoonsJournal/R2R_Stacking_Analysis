// rc10 S8-27d ④: a failed table job says its reason in words — the server's message, else the status in words, never the key.
import { describe, expect, it } from 'vitest';
import { exportWhy } from './exportJob';

describe('the table job\'s failure reason (rc10 S8-27d ④)', () => {
  it('the message as given · a status without a message in words · an unknown status —', () => {
    expect(exportWhy({ status: 'failed', error: 'ValueError: 표가 큼' })).toBe('ValueError: 표가 큼');
    expect(exportWhy({ status: 'failed' })).toBe('서버의 계산이 실패함');
    expect(exportWhy({ status: 'failed', error: null })).toBe('서버의 계산이 실패함');
    expect(exportWhy({ status: 'weird_state' })).toBe('—');
  });
});
