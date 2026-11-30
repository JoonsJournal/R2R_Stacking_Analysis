import { describe, expect, it } from 'vitest';
import { layout } from './sankeyLayout';

// 차례 5 (S7_차례5_걸음0_Sankey '띠의 합이 맞는 시험 — 그림'): a node is max(in, out) tall · a middle node: in = out · a band
// is as thick at both ends · the thinnest band ≥ minPx.
describe('sankey layout', () => {
  const nodes = [{ id: 'f', col: 0 }, { id: 'equip', col: 1 }, { id: 'roll', col: 1 }, { id: 'other', col: 1 }, { id: 'E14', col: 2 }, { id: 'E8', col: 2 }, { id: 'R13', col: 2 }];
  const links = [{ from: 'f', to: 'equip', value: 0.45 }, { from: 'f', to: 'roll', value: 0.45 }, { from: 'f', to: 'other', value: 0.001 },
    { from: 'equip', to: 'E14', value: 0.3 }, { from: 'equip', to: 'E8', value: 0.15 }, { from: 'roll', to: 'R13', value: 0.45 }];
  const L = layout(nodes, links, { width: 600, height: 300, nodeW: 10, gap: 8, minPx: 2 });
  const n = (id: string) => L.nodes.find((x) => x.id === id)!;
  it('heights: max(in, out) · the middle nodes take in what they give out', () => {
    for (const x of L.nodes) expect(x.v).toBeCloseTo(Math.max(x.inV, x.outV), 12);
    for (const id of ['equip', 'roll']) expect(n(id).inV).toBeCloseTo(n(id).outV, 12);
    expect(n('f').h).toBeCloseTo(0.901 * L.k, 9);
  });
  it('a band leaves and arrives inside its nodes, as thick at both ends · the thinnest is 2 px (not hidden)', () => {
    for (const l of L.links) { const a = n(l.from), b = n(l.to);
      expect(l.y0 - l.w / 2).toBeGreaterThanOrEqual(a.y - 1e-9); expect(l.y1 + l.w / 2).toBeLessThanOrEqual(b.y + b.h + 1e-9);
      expect(l.path.startsWith(`M${l.x0},${l.y0}`) && l.path.endsWith(`${l.x1},${l.y1}`)).toBe(true); }
    expect(L.links.find((l) => l.to === 'other')!.w).toBe(2);
    expect(L.links.every((l) => l.w >= 2)).toBe(true);
  });
  it('the tallest column fits the height', () => { expect(L.height).toBeLessThanOrEqual(300 + 2 + 1e-9); });
});
