import { describe, expect, it } from 'vitest';
import type { Diagnosis } from '../api';
import { diagMarkdown } from './diagMarkdown';

const d: Diagnosis = {
  equip_id: 'EQ1', product: 'P1', rolls: ['R1', 'R2'], level: 2, head: { inside: '회전', rho: '되돌아감 100 %', along: '흐름' }, impact: '자랄수록 MARGIN 이 낮음',
  margin_line: 'bar 안에서 자라는 양이 쓰는 설계 마진: 없음 30 %', evidence: [{ id: 'E2', text: '회전 (몫 100 %)', kind: 'support' }], found: ['A7'],
  candidates: [{ id: 'H1', side: 'equip', cases: ['A7'], score: 2, p: 0.5, pct: '50 %', range: ['40 %', '60 %'], strength: '보통', support: [{ fact: 'f', text: '같은 방향', bundle: 'b' }], oppose: [], check: '롤러 정렬' }],
  sides: { equip: { p: 0.5, pct: '50 %', range: ['40 %', '60 %'] } }, other: '20 %', undecided: null, verdict: '설비 쪽에 가까움',
  factors: [], requests: [{ id: 'q1', what: '정비 기록', ease: 1, where: '데이터', link: null, ready: true, why: '시점을 가름', pairs: [] }],
  trust: { rolls: 2, bars: 40, used: 38, limits: ['롤 2개의 결과'] },
};

describe('diagMarkdown (RC8 U-9)', () => {
  it('orders 결론 → 근거 → 확인할 것 → 한계 and carries the diagnosis words', () => {
    const md = diagMarkdown(d, (id) => (id === 'H1' ? '롤러 기울어짐' : id), new Date(2026, 10, 21, 9, 5));
    const at = (s: string) => md.indexOf(s);
    expect(at('## 1. 결론')).toBeLessThan(at('## 2. 근거'));
    expect(at('## 2. 근거')).toBeLessThan(at('## 3. 확인할 것'));
    expect(at('## 3. 확인할 것')).toBeLessThan(at('## 4. 한계'));
    expect(md).toContain('# 롤 경향 진단 — EQ1 · P1');
    expect(md).toContain('2026-11-21 09:05');
    expect(md).toContain('설비 쪽: 50 % (40 % ~ 60 %)');
    expect(md).toContain('| H1 롤러 기울어짐 | 설비 |');
    expect(md).toContain('- H1 롤러 기울어짐: 롤러 정렬');
    expect(md).toContain('1. 정비 기록 — 시점을 가름 (넣는 곳: 데이터)');
    expect(md).toContain('- 롤 2개의 결과');
    expect(md).toContain('설계 마진: 없음 30 %');
  });
});
