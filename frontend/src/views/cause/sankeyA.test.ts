import { describe, expect, it } from 'vitest';
import type { CauseContrib } from '../../api';
import { sankeyA } from './sankeyA';

const base: CauseContrib = { enough: true, why: null, n_rolls: 6, n_bars: 72, rms_um: 8.2, covered_pct: 71, n_boot: 400,
  where: { roll: 40, bar: 45, layer: 15 }, rest: 74,
  modes: [{ mode: 'Sx', share: 60, roll: 30, bar: 25, layer: 5 }, { mode: 'Tx', share: 38, roll: 10, bar: 18, layer: 10 }, { mode: 'Ky', share: 2, roll: 0, bar: 2, layer: 0 }],
  families: [{ key: 'settle', mode: 'Sx', sized: true, x: 26, q: 0.5 }, { key: 'sway', mode: 'Ty', sized: false }],
  fold: { A: 'none', families: { settle: false } } };
const sum = (g: ReturnType<typeof sankeyA>, from: (id: string) => boolean) => g!.links.filter((l) => from(l.from)).reduce((a, l) => a + l.value, 0);

describe('sankeyA (차례 5 걸음 3 · S7-56a)', () => {
  it('what goes in comes out · 100 on each side', () => {
    const g = sankeyA(base, 'settle')!;
    expect(sum(g, (id) => id.startsWith('w:'))).toBeCloseTo(100, 6);
    expect(sum(g, (id) => id.startsWith('m:'))).toBeCloseTo(100, 6);
    expect(g.links.find((l) => l.to === 'f:settle')!.value).toBe(26);
    expect(g.nodes.find((n) => n.id === 'm:etc')!.label).toContain('그 밖의 모드 2 %');
    expect(g.head).toContain('약 71 %');
  });
  it('fold merge · fold all · too few rolls · small (and its expand)', () => {
    const m = sankeyA({ ...base, fold: { A: 'merge', families: {} } }, 'settle')!;
    expect(m.nodes.filter((n) => n.kind === 'where').map((n) => n.part)).toEqual(['rb', 'layer']);
    expect(sankeyA({ ...base, fold: { A: 'all', families: {} } }, 'settle')!.nodes.map((n) => n.kind)).toEqual(['fold']);
    expect(sankeyA({ ...base, enough: false, why: 'rolls', n_rolls: 4 }, 'settle')!.why).toContain('롤 4개(5개부터)');
    const s = { ...base, enough: false, why: 'small', rms_um: 3.1, fold: { A: 'all' as const, families: {} } };
    expect(sankeyA(s, 'settle')!.nodes.map((n) => n.kind)).toEqual(['fold']);
    const open = sankeyA(s, 'settle', true)!;
    expect(open.nodes.some((n) => n.kind === 'mode')).toBe(true);
    expect(open.why).toContain('잡음일 수 있음');
  });
  it('an unsized phenomenon — no A′ band · a folded one — none either', () => {
    const g = sankeyA(base, 'sway')!;
    expect(g.nodes.some((n) => n.kind === 'fam')).toBe(false);
    expect(g.why).toContain('크기를 재지 않는');
    expect(sankeyA({ ...base, fold: { A: 'none', families: { settle: true } } }, 'settle')!.nodes.some((n) => n.kind === 'fam')).toBe(false);
  });
});
