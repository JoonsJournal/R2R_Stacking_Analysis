// 7단계 차례 5 (S7_차례5_걸음0_Sankey §'그리는 길'): the Sankey's layout — pure, no dependency. The columns are fixed (the
// caller says each node's column and order); a node is as tall as the larger of what goes in and what comes out (a middle
// node: the two are the same — the sums are tested); a band is as thick at both ends; the thinnest band is `minPx` at least
// (never hidden — its true value is in its words). Bands leave a node in the order given and arrive in the order given.

export type SNode = { id: string; col: number; value?: number };
export type SLink = { from: string; to: string; value: number };
export type PNode = { id: string; col: number; x: number; y: number; h: number; inV: number; outV: number; v: number };
export type PLink = SLink & { w: number; x0: number; y0: number; x1: number; y1: number; path: string };

export function layout(nodes: SNode[], links: SLink[], o: { width: number; height: number; nodeW: number; gap: number; minPx: number }) {
  const inV = new Map<string, number>(), outV = new Map<string, number>();
  for (const l of links) { outV.set(l.from, (outV.get(l.from) ?? 0) + l.value); inV.set(l.to, (inV.get(l.to) ?? 0) + l.value); }
  const val = (n: SNode) => Math.max(inV.get(n.id) ?? 0, outV.get(n.id) ?? 0, n.value ?? 0);
  const cols = [...new Set(nodes.map((n) => n.col))].sort((a, b) => a - b);
  const byCol = cols.map((c) => nodes.filter((n) => n.col === c));
  const most = byCol.reduce((m, ns) => Math.max(m, ns.length), 1);
  const tot = byCol.reduce((m, ns) => Math.max(m, ns.reduce((s, n) => s + val(n), 0)), 0) || 1;
  const k = Math.max(0, o.height - o.gap * (most - 1)) / tot;
  const step = cols.length > 1 ? (o.width - o.nodeW) / (cols.length - 1) : 0;
  const placed = new Map<string, PNode>();
  byCol.forEach((ns, i) => { let y = 0;
    for (const n of ns) { const v = val(n), h = Math.max(o.minPx, v * k);
      placed.set(n.id, { id: n.id, col: n.col, x: i * step, y, h, inV: inV.get(n.id) ?? 0, outV: outV.get(n.id) ?? 0, v }); y += h + o.gap; } });
  const outAt = new Map<string, number>(), inAt = new Map<string, number>();
  const out: PLink[] = [];
  for (const l of links) {
    const a = placed.get(l.from), b = placed.get(l.to);
    if (!a || !b) continue;
    const w = Math.max(o.minPx, l.value * k);
    const y0 = a.y + (outAt.get(a.id) ?? 0) + w / 2, y1 = b.y + (inAt.get(b.id) ?? 0) + w / 2;
    outAt.set(a.id, (outAt.get(a.id) ?? 0) + w); inAt.set(b.id, (inAt.get(b.id) ?? 0) + w);
    const x0 = a.x + o.nodeW, x1 = b.x, xm = (x0 + x1) / 2;
    out.push({ ...l, w, x0, y0, x1, y1, path: `M${x0},${y0} C${xm},${y0} ${xm},${y1} ${x1},${y1}` });
  }
  const ps = [...placed.values()];
  return { nodes: ps, links: out, k, height: ps.reduce((m, n) => Math.max(m, n.y + n.h), 0) }; // (no spread — K-1)
}
