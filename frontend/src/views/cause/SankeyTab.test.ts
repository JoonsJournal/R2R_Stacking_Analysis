import { describe, expect, it } from 'vitest';
import type { CauseFamily } from '../../api';
import { sankeyB } from './SankeyTab';

// 차례 5 걸음 2: the B layer's bands = the answer's numbers — into each side what its candidates take out · the family's
// bands add to 1 with 그 밖 and the share not told apart (drawn whenever it is over 0) · an older answer: none.
describe('sankeyB', () => {
  const c = (id: string, side: string, p: number) => ({ id, side, p, pct: '', range: ['', ''], range_p: [p / 2, p * 1.5], support: [], oppose: [], unknown: [], score: 0, bundles: {}, strength: '' });
  const f = { key: 'settle', title: '롤 초반의 자리 잡기', verdict: '가를 수 없음', sides: { equip: { p: 0.45, pct: '', range: ['', ''] }, roll: { p: 0.45, pct: '', range: ['', ''] } },
    p_other: 0.07, p_undecided: 0.03, candidates: [c('R13', 'roll', 0.45), c('E14', 'equip', 0.15), c('E8', 'equip', 0.15), c('E12', 'equip', 0.15)] } as unknown as CauseFamily;
  it('sums: side in = its candidates out · the family out = 1', () => {
    const g = sankeyB(f)!;
    const sum = (pred: (l: { from: string; to: string; value: number }) => boolean) => g.links.filter(pred).reduce((s, l) => s + l.value, 0);
    expect(sum((l) => l.from === 'fam')).toBeCloseTo(1, 12);
    for (const s of ['equip', 'roll']) expect(sum((l) => l.from === `s:${s}`)).toBeCloseTo(sum((l) => l.to === `s:${s}`), 12);
    expect(g.nodes.map((n) => n.id)).toEqual(['fam', 's:equip', 's:roll', 'other', 'undecided', 'c:E14', 'c:E8', 'c:E12', 'c:R13']);
  });
  it('no undecided share: no node · an older answer (no numbers): null', () => {
    expect(sankeyB({ ...f, p_undecided: 0 } as CauseFamily)!.nodes.some((n) => n.id === 'undecided')).toBe(false);
    expect(sankeyB({ ...f, p_other: undefined } as unknown as CauseFamily)).toBeNull();
  });
});
