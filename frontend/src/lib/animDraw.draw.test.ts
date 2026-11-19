// RC6 ANIMATION 10.1 #2 · #5 · #9 · #11 · #23 on draw() itself: a fake canvas records what is drawn — the points' places
// (design place + move × factor), the arrows' lengths against the largest change, the afterimages' alpha and radius by age
// (and between two ages in the 0.25 s step), and no colour value written into the animation's screen code.
import { describe, expect, it } from 'vitest';
import type { FpLayers } from '../api';
import { draw, type Draw } from './animDraw';
import { LAYER } from './palette';

type Op = { op: string; a: number[]; alpha: number; stroke: string; fill: string; lw: number };
function fakeCtx() {
  const ops: Op[] = [];
  const st = { globalAlpha: 1, strokeStyle: '', fillStyle: '', lineWidth: 1, font: '', textAlign: '' };
  const rec = (op: string) => (...a: number[]) => { ops.push({ op, a, alpha: st.globalAlpha, stroke: String(st.strokeStyle), fill: String(st.fillStyle), lw: st.lineWidth }); };
  const ctx = new Proxy(st as Record<string, unknown>, {
    get: (t, k: string) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 10 }) : rec(k)),
    set: (t, k: string, v) => { t[k] = v; return true; },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, ops };
}
const cams = [{ name: 'FP1', corner: 'TL', xy: [-1, 1] }, { name: 'FP2', corner: 'TR', xy: [1, 1] }, { name: 'FP3', corner: 'BR', xy: [1, -1] }, { name: 'FP4', corner: 'BL', xy: [-1, -1] }];
const D = { equip_id: 'E', product: 'P', rolls: ['R'], cams, bars: [] } as unknown as FpLayers;
const base = (over: Partial<Draw>): Draw => ({ ref: [], start: [], now: [], startsAgo: [], sameAgo: [], trail: [], join: false, arrows: 'off', maxUm: 0,
  agePhase: 1, flash: null, stopped: false, square: true, ...over });
const W = 500, H = 500;
const SRC = import.meta.glob(['../views/roll/AnimWindow.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe('animation drawing (ANIMATION 10.1)', () => {
  it('#2 a point sits at its design place + (value − reference) × factor; at the smallest factor the three squares meet', () => {
    const now: [number, number][] = [[2, 0], [0, 1], [-1, -1], [0, 0]];
    const half = Math.min(W, H) * 0.32, k = half * 10; // (px per µm: half ÷ the largest |x| (1) × factor 10)
    const { pts } = draw(fakeCtx().ctx, W, H, D, { factor: 10, zoom: 1, tx: 0, ty: 0 }, base({ now }), null);
    pts.forEach((p, c) => {
      expect(p[0]).toBeCloseTo(W / 2 + cams[c].xy[0] * half + now[c][0] * k, 6);
      expect(p[1]).toBeCloseTo(H / 2 - cams[c].xy[1] * half - now[c][1] * k, 6);
    });
    const tiny = { factor: 1e-4, zoom: 1, tx: 0, ty: 0 };
    const a = draw(fakeCtx().ctx, W, H, D, tiny, base({ now: [[3, 3], [3, 3], [3, 3], [3, 3]] }), null).pts;
    const b = draw(fakeCtx().ctx, W, H, D, tiny, base({ now: [[0, 0], [0, 0], [0, 0], [0, 0]] }), null).pts;
    a.forEach((p, c) => expect(Math.hypot(p[0] - b[c][0], p[1] - b[c][1])).toBeLessThan(2));
  });

  it('#5 the arrows: the largest change the longest, half the change half the length, under 5 % none', () => {
    const { ctx, ops } = fakeCtx();
    draw(ctx, W, H, D, { factor: 1, zoom: 1, tx: 0, ty: 0 }, base({ now: [[10, 0], [5, 0], [0.4, 0], [0, 0]], arrows: 'split', maxUm: 10 }), null);
    const segs: number[] = [];
    let from: number[] | null = null;
    for (const o of ops) {
      if (o.op === 'moveTo') from = o.a;
      else if (o.op === 'lineTo' && from && o.stroke === LAYER.arrow) { segs.push(Math.hypot(o.a[0] - from[0], o.a[1] - from[1])); from = null; }
    }
    const shafts = segs.filter((l) => l > 9); // (the heads are short strokes of the triangle, filled)
    expect(shafts.length).toBe(2);
    expect(shafts[1] / shafts[0]).toBeCloseTo(0.5, 6);
  });

  it('#9 · #11 the afterimages: alpha 0.09 × (11 − n), radius 5 − 0.25 n; in the 0.25 s step between two ages', () => {
    const one = (phase: number) => {
      const { ctx, ops } = fakeCtx();
      const ago = Array.from({ length: 10 }, (_, j) => [[j + 1, 0], null, null, null] as ([number, number] | null)[]);
      draw(ctx, W, H, D, { factor: 1, zoom: 1, tx: 0, ty: 0 }, base({ now: [[0, 0], null, null, null], sameAgo: ago, agePhase: phase }), null);
      const out: number[][] = [];
      let r = 0;
      for (const o of ops) { if (o.op === 'arc') r = o.a[2]; else if (o.op === 'fill' && o.fill === LAYER.now && o.alpha < 1) out.push([+o.alpha.toFixed(3), +r.toFixed(3)]); }
      return out;
    };
    const at1 = one(1);
    expect(at1.map((x) => x[0])).toEqual([0.9, 0.81, 0.72, 0.63, 0.54, 0.45, 0.36, 0.27, 0.18, 0.09]);
    expect(at1.map((x) => x[1])).toEqual([4.75, 4.5, 4.25, 4, 3.75, 3.5, 3.25, 3, 2.75, 2.5]);
    const mid = one(0.5); // (half way to the next age: each one between its two steps)
    mid.slice(0, 9).forEach(([a], j) => { expect(a).toBeLessThan(at1[j][0] + 0.09 + 1e-9); expect(a).toBeGreaterThan(at1[j][0] - 1e-9); });
  });

  it('#23 the animation screen code writes no colour value of its own (theme names: LAYER · PLAYHEAD)', () => {
    for (const src of Object.values(SRC)) {
      expect(src.replace(/var\(--[\w-]+, #[0-9A-Fa-f]{6}\)/g, '').match(/#[0-9A-Fa-f]{6}\b/g) ?? []).toEqual([]); // (a CSS variable's fallback is the theme's)
    }
  });
});
