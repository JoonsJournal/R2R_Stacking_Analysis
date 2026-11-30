import { describe, expect, it } from 'vitest';
import type { CauseFamily } from '../../api';
import { evidenceRows } from './EvidenceTable';

// 7단계 차례 4 걸음 2: the evidence table's rows — every evidence named, weighed ones first, candidates by probability.
describe('evidenceRows', () => {
  it('rows = the evidence named · cells = support / oppose / unknown / none · weighed rows first · columns by p', () => {
    const c = (id: string, p: number, support: string[], oppose: string[], unknown: string[]) => ({ id, p, support, oppose, unknown, side: 'roll', score: 0, bundles: {}, pct: `${p * 100} %`, range: ['', ''], strength: '' });
    const f = { key: 'k', title: 't', candidates: [c('E1', 0.2, [], ['사행'], ['다시 시작']), c('R1', 0.6, ['사행'], [], ['여러 롤'])] } as unknown as CauseFamily;
    const { cands, rows } = evidenceRows(f);
    expect(cands.map((x) => x.id)).toEqual(['R1', 'E1']);
    expect(rows.map((r) => r.name)).toEqual(['사행', '다시 시작', '여러 롤']);
    expect(rows[0].cells).toEqual({ R1: 'support', E1: 'oppose' });
    expect(rows[1].cells).toEqual({ R1: null, E1: 'unknown' });
  });
});
