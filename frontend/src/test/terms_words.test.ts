// Review S4-9: words of the work (stages · slices · "the first model window") never reach the screen — every
// registered term is checked. A place not built yet says it in the U-46 form ("다음 판에서").
import { describe, expect, it } from 'vitest';
import '../baro/terms';
import '../core/testkit/app';
import { t, termKeys } from '../core/terms';

const WORK = /조각|단계 차례|본보기|[0-9]단계|차례 [0-9]|스파이크|검토 S/;

describe('no words of the work in the registered terms (S4-9)', () => {
  it('every term is plain screen words', () => {
    const bad = termKeys().filter((k) => WORK.test(t(k))).map((k) => `${k}: ${t(k)}`);
    expect(bad).toEqual([]);
  });
});
