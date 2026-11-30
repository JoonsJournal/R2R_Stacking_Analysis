import { describe, expect, it } from 'vitest';
import { EQVIEW_RECORDS, EQVIEW_ROLLMARKS, markIndex, marksQuestion, recordsQuestion } from './timelineMarks';

// 7단계 차례 3 걸음 3 (S7-37 §2): the timeline's phenomenon marks and the equipment records — the questions and the lookup.
describe('timeline marks', () => {
  it('asks the target · the fence · the phenomenon; reads a roll and a row', () => {
    const q = marksQuestion('ds', 'k', { only: { model: ['M1'] }, period: ['2026-11-02T00:00:00', '2026-11-03T23:59:59'] }, ['EQ1', 'EQ2'], 'settle');
    expect(EQVIEW_ROLLMARKS.url(q, 'sum')).toBe('/eqview/rollmarks?ph=settle&eqs=EQ1%2CEQ2&models=M1&from=2026-11-02T00%3A00%3A00&to=2026-11-03T23%3A59%3A59');
    expect(EQVIEW_ROLLMARKS.url(marksQuestion('ds', 'k', {}, [], 'jig'), 'sum')).toBe('/eqview/rollmarks?ph=jig');
    expect(EQVIEW_ROLLMARKS.prepare!(q)).toBe('/eqview/phenom/ensure?front=EQ1%2CEQ2');
    expect(EQVIEW_ROLLMARKS.prepare!(marksQuestion('ds', 'k', {}, [], 'jig'))).toBe('/eqview/phenom/ensure?front=');
    expect(EQVIEW_RECORDS.url(recordsQuestion('ds', 'k', []), 'sum')).toBe('/eqview/records');
    expect(EQVIEW_RECORDS.url(recordsQuestion('ds', 'k', ['EQ1']), 'sum')).toBe('/eqview/records?eqs=EQ1');
    const ix = markIndex({ ph: 'settle', rolls: [{ eq: 'EQ1', product: 'M1', roll: 'R1', state: 'hit' }, { eq: 'EQ2', product: 'M1', roll: 'R2', state: 'pending' }],
      eqs: { EQ1: { n: 3, read: 3, seen: 2, hit: 1 }, EQ2: { n: 4, read: 1, seen: 1, hit: 0 } } });
    expect(ix.state('EQ1|M1|R1')).toBe('hit');
    expect(ix.state('EQ9|M1|R1')).toBeNull();
    expect(ix.row('EQ1')).toEqual({ text: '1 / 2', reading: false });
    expect(ix.row('EQ2')).toEqual({ text: '계산 1 / 4', reading: true });
    expect(markIndex(null).row('EQ1')).toBeNull();
  });
});
