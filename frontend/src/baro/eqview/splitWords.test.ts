// 7단계 차례 1 걸음 5 — the split's words on the grid (S7_차례1_걸음0 §5-5 · S7-19 물음 ⑤ · U-125): every row word has its short
// mark, its '때' and '다음' as the design's table says; 'cannot' says why and how many more rolls; the head counts what can
// be told apart; '[가를 수 있는 것만]' keeps those. (The synthetic set gives only 'cannot' — one model per equipment — so
// the words are seen here, on a made answer.)
import { describe, expect, it } from 'vitest';
import '../terms';
import { t } from '../../core/terms';
import { canCount, canKeep, colMark, colTip, rowMark, rowSay, rowTip, type Split } from './splitWords';

const S: Split = {
  groups: 1, n_boot: 400,
  rows: {
    EQ01: { word: 'eq_only', effect: 0.4, lo: 0.21, hi: 0.58, q: 0.001, sig: true },
    EQ02: { word: 'model_only', effect: 0.02, lo: -0.1, hi: 0.12 },
    EQ03: { word: 'both', effect: 0.3, lo: 0.1, hi: 0.5, sig: true },
    EQ04: { word: 'unclear', effect: 0.01, lo: -0.08, hi: 0.09 },
    EQ05: { word: 'trend', effect: 0.05, lo: -0.2, hi: 0.3 },
    EQ06: { word: 'cannot', why: 'one_model', more: 3 },
  },
  cols: { M1: { word: 'any_eq', effect: 0.3, lo: 0.12, hi: 0.45 }, M2: { word: 'unclear', effect: 0 }, M3: { word: 'cannot' } },
};

describe('the split on the grid', () => {
  it('every word has its short mark, its when and its next — no term key shows through', () => {
    for (const [eq, w] of Object.entries(S.rows)) {
      const lines = rowTip(eq, w);
      expect(lines.join(' ')).not.toMatch(/baro\.split/);
      expect(rowMark(w)!.text).not.toMatch(/baro\.split/);
      if (w.word !== 'cannot') { expect(lines[1]).toMatch(/^때: /); expect(lines[2]).toMatch(/^다음: /); }
    }
    expect(rowTip('EQ01', S.rows.EQ01)).toEqual(['EQ01 · 제품 모델과 상관없음', '때: 설비 효과의 구간이 0 을 벗어남 · 그 줄에 튀는 칸 없음', '다음: 그 설비를 잡음',
      '효과 +40 %p (95 % 구간 +21 %p ~ +58 %p)']);
    expect(rowMark(S.rows.EQ01)).toEqual({ text: '설비', tone: 'strong' });
    expect(rowMark(S.rows.EQ02)!.tone).toBe('mid');
    expect(rowMark(S.rows.EQ04)!.tone).toBe('muted');
  });
  it("'cannot' says why and how many more rolls of another model", () => {
    expect(rowTip('EQ06', S.rows.EQ06)).toEqual(['EQ06 · 가를 수 없음', t('baro.split.why.one_model'), '다른 모델의 롤 3개 더']);
    expect(rowMark(undefined)).toBeNull();
  });
  it('columns: any equipment of that model · unclear · cannot (no mark)', () => {
    expect(colMark(S.cols.M1)).toEqual({ text: '●', tone: 'strong' });
    expect(colMark(S.cols.M3)!.text).toBe('');
    expect(colTip('M1', S.cols.M1)[0]).toBe('M1 · 그 제품 모델이면 어느 설비나');
    expect(colTip('M3', S.cols.M3)).toEqual(['M3 · 가를 수 없음']);
  });
  it('the head counts what can be told apart · [가를 수 있는 것만] keeps it', () => {
    expect(canCount(S)).toEqual({ eq: [5, 6], model: [2, 3] });
    const k = canKeep(S);
    expect([...k.rows].sort()).toEqual(['EQ01', 'EQ02', 'EQ03', 'EQ04', 'EQ05']);
    expect([...k.cols].sort()).toEqual(['M1', 'M2']);
  });
});

// 검토 S7-40a §2: the split's head line — nothing told apart → why and what helps · under 5 % → the counts with those words.
import { splitLine, splitWeak } from './splitWords';
describe('splitLine', () => {
  it('why when nothing · a hint when under 5 % · the counts else', () => {
    expect(splitLine({ groups: 0 }, { eq: [0, 147], model: [0, 40] })).toMatch(/설비와 제품 모델이 겹쳐 있어 가를 수 없습니다 — 기간을 넓히면\(2 주쯤\)/);
    expect(splitLine({ groups: 1 }, { eq: [3, 147], model: [0, 40] })).toMatch(/^가를 수 있는 설비 3 \/ 147 · 모델 0 \/ 40 — 설비와 제품 모델이 거의 겹쳐/);
    expect(splitLine({ groups: 3 }, { eq: [42, 147], model: [26, 40] })).toBe('가를 수 있는 설비 42 / 147 · 모델 26 / 40');
    expect(splitLine(null, null)).toBeNull();
  });
});
describe('splitWeak', () => {
  it('nothing or under 5 % → weak', () => {
    expect(splitWeak({ groups: 0 }, { eq: [0, 10] })).toBe(true);
    expect(splitWeak({ groups: 1 }, { eq: [3, 147] })).toBe(true);
    expect(splitWeak({ groups: 3 }, { eq: [42, 147] })).toBe(false);
    expect(splitWeak(null, null)).toBe(false);
  });
});

describe('rowSay (rc9 S8-27d ②)', () => {
  it('the terms\' words, never the server\'s keys · an unknown key is —', () => {
    expect(rowSay({ word: 'cannot', why: 'one_model_read' })).toBe(`${t('baro.split.row.cannot')} — ${t('baro.split.why.one_model_read')}`);
    expect(rowSay({ word: 'cannot', why: 'one_model_read' })).not.toMatch(/cannot|one_model/);
    expect(rowSay({ word: 'new_key' })).toBe('—');
    expect(rowSay(null)).toBe('—');
  });
});
