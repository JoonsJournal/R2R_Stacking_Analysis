// 7단계 차례 3 걸음 1 — 설비 타임라인 in a window (S7_차례3_걸음0 §3): its first address is the data set in use by name (the
// user's way — rc8's first sort is 'C 이하 비율') · the kind takes equipment and the data set whole when nothing is picked ·
// its level row is 설비 분석's column (as the old row read it — D open · EP ↑ · B ✕).
import { describe, expect, it } from 'vitest';
import './terms';
import { KINDS } from './kinds';
import { cellOf, kindRows } from './levels';
import { timelineEntry } from './eqtimelineBody';

const picked = (level: string) => ({ level, n: { eq: 2, model: 1, roll: 0, bar: 0 }, empty: false }) as never;

describe('설비 타임라인', () => {
  it('the first address: the data set, by name', () => {
    const u = new URL(`http://x${timelineEntry('ds 1')}`);
    expect(u.pathname).toBe('/timeline');
    expect(u.searchParams.get('dataset')).toBe('ds 1');
    expect(u.searchParams.get('sort')).toBe('name');
  });
  it('the kind: equipment · the data set whole · 설비 분석\'s column', () => {
    const k = KINDS.list.find((x) => x.id === 'eqtimeline')!;
    expect(k.takes).toMatchObject({ unit: 'eq', empty: 'root' });
    expect(k.done).toBe(true); // (차례 3 걸음 2 — 검토 S7-36 §1: 켬)
    const row = kindRows(KINDS.list).find((r) => r.id === 'eqtimeline')!;
    expect(row.of).toBe('eq');
    expect(cellOf(row, picked('D')).cell).toBe('open');
    expect(cellOf(row, picked('E1')).cell).toBe('open');
    expect(cellOf(row, picked('EP')).cell).toBe('up');
    expect(cellOf(row, picked('B')).cell).toBe('up'); // (검토 S7-138: above a bar is one — read up)
  });
});
