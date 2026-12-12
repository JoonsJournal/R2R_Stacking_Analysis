// U-186 ① (검토 S7-98 §2 · 걸음 0 S7_rc5_걸음0_그림문자): the picture letters — one source for four sets on one 48 grid:
//   A shape — the bar's stacked outline seen from the side (rc8 ShapeIcon's paths — the old frame draws these same ones)
//   B mode  — how one layer's plate lies, seen from above (dashed = the design · solid = the actual, exaggerated)
//   C ph    — the map's seven phenomena as a small scene
//   D solid — a 3D shape index as an oblique box (the bottom face = the first layer · the tinted top = the last)
// Keys are the code's own (no new names): modes Tx Ty Sx Sy rot shear Kx Ky (order7 / animDraw) · phenomena the map's
// (eqmapBody PHENOMENA) · shapes rc8 SHAPE_KO · indices the card keys. A glyph is a list of marks with a role (design ·
// actual · hit · fill) — the theme colours them (never a colour written here); a size never says an amount — the level
// (1 · 2 · 3 — the same form a little / clearly / much) and a five-cell gauge under it do. Pure (no React here).

export type GlyphSet = 'shape' | 'mode' | 'ph' | 'solid';
export type Role = 'design' | 'actual' | 'hit' | 'fill';
export type Mark =
  | { k: 'path'; d: string; role: Role }
  | { k: 'circle'; cx: number; cy: number; r: number; role: Role }
  | { k: 'poly'; pts: [number, number][]; role: Role; closed?: boolean };
export type Level = 1 | 2 | 3;
type Make = (level: Level, sign: 1 | -1) => Mark[];

const P = (d: string, role: Role = 'actual'): Mark => ({ k: 'path', d, role });
const poly = (pts: [number, number][], role: Role = 'actual', closed = true): Mark => ({ k: 'poly', pts, role, closed });
const A3 = (l: Level) => [0.5, 1, 1.7][l - 1]; // (how strongly a level bends the form)

// ── A · shapes (rc8 ShapeIcon — moved here; the old frame reads them from here) ──
export const SHAPE_PATHS: Record<string, string> = {
  normal: 'M12 6 L36 6 L36 42 L12 42 Z',
  tilt: 'M8 42 L30 42 L40 6 L18 6 Z',
  bow: 'M12 42 Q24 24 12 6 L36 6 Q48 24 36 42 Z',
  waist: 'M10 42 Q22 24 10 6 L38 6 Q26 24 38 42 Z',
  barrel: 'M14 42 Q2 24 14 6 L34 6 Q46 24 34 42 Z',
  zigzag: 'M12 42 L36 42 L32 36 L38 30 L32 24 L38 18 L32 12 L36 6 L12 6 L16 12 L10 18 L16 24 L10 30 L16 36 Z',
  twist: 'M12 42 L36 42 L30 6 L18 6 Z M12 42 L30 6 M36 42 L18 6',
  periodic: 'M12 42 Q8 36 12 30 Q16 24 12 18 Q8 12 12 6 L36 6 Q40 12 36 18 Q32 24 36 30 Q40 36 36 42 Z',
  s_shape: 'M10 42 C18 32 6 16 14 6 L38 6 C30 16 42 32 34 42 Z',
  step: 'M10 42 L10 24 L18 24 L18 6 L42 6 L42 24 L34 24 L34 42 Z',
  kink: 'M12 42 L12 24 L22 6 L42 6 L36 24 L36 42 Z',
};

// ── B · modes: the design plate 24 × 24 at the middle (dashed) and the actual one (solid) ──
const C = 24, H = 12; // (the middle · the half side)
const sq = (pts: [number, number][]) => poly(pts, 'actual');
const design = poly([[C - H, C - H], [C + H, C - H], [C + H, C + H], [C - H, C + H]], 'design');
const rot = (pts: [number, number][], deg: number): [number, number][] => { const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return pts.map(([x, y]) => [C + (x - C) * c - (y - C) * s, C + (x - C) * s + (y - C) * c]); };
const box = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const MODE: Record<string, Make> = {
  Tx: (l, s) => [design, sq(box(C - H + s * 5 * A3(l), C - H, C + H + s * 5 * A3(l), C + H))],
  Ty: (l, s) => [design, sq(box(C - H, C - H - s * 5 * A3(l), C + H, C + H - s * 5 * A3(l)))], // (CD up)
  Sx: (l, s) => [design, sq(box(C - H - s * 4 * A3(l), C - H, C + H + s * 4 * A3(l), C + H))],
  Sy: (l, s) => [design, sq(box(C - H, C - H - s * 4 * A3(l), C + H, C + H + s * 4 * A3(l)))],
  rot: (l, s) => [design, sq(rot(box(C - H, C - H, C + H, C + H), s * 9 * A3(l)))],
  shear: (l, s) => { const d = s * 5 * A3(l); return [design, sq([[C - H + d, C - H], [C + H + d, C - H], [C + H - d, C + H], [C - H - d, C + H]])]; },
  Kx: (l, s) => { const d = s * 4 * A3(l); return [design, sq([[C - H + d, C - H], [C + H - d, C - H], [C + H + d, C + H], [C - H - d, C + H]])]; }, // (the top narrower — X along Y)
  Ky: (l, s) => { const d = s * 4 * A3(l); return [design, sq([[C - H, C - H + d], [C + H, C - H - d], [C + H, C + H + d], [C - H, C + H - d]])]; },
  // (검토 S7-112 ①: Sankey A's own two — rolltrend/modes.py: Ax = the +CD and −CD sides slide opposite along MD (top right · bottom left) ·
  //  By = the front and back sides slide opposite along CD (right up · left down); rot is the two together)
  Ax: (l, s) => { const d = s * 5 * A3(l); return [design, sq([[C - H + d, C - H], [C + H + d, C - H], [C + H - d, C + H], [C - H - d, C + H]])]; },
  By: (l, s) => { const d = s * 5 * A3(l); return [design, sq([[C - H, C - H + d], [C + H, C - H - d], [C + H, C + H - d], [C - H, C + H + d]])]; },
};

// ── C · phenomena: one scene each ──
const PH: Record<string, Make> = {
  settle: () => [P('M6 40 H42', 'design'), P('M6 12 H13 V20 H20 V27 H27 V31 H34 V33 H42'), { k: 'circle', cx: 9.5, cy: 12, r: 2.2, role: 'hit' }], // (steps down, then flat)
  radius: () => [{ k: 'circle', cx: 22, cy: 24, r: 15, role: 'design' }, { k: 'circle', cx: 22, cy: 24, r: 9, role: 'actual' }, { k: 'circle', cx: 22, cy: 24, r: 3.5, role: 'actual' },
    P('M44 24 H33 M36 20.5 L32.5 24 L36 27.5', 'hit')], // (a roll · from the outside to the core)
  sway: () => [P('M4 18 C12 10 20 26 28 18 S40 10 44 18'), P('M4 30 C12 22 20 38 28 30 S40 22 44 30'), P('M4 24 H44', 'design')], // (a winding band)
  cam_noise: () => [poly(box(10, 10, 38, 38), 'design'), { k: 'circle', cx: 10, cy: 10, r: 2, role: 'actual' }, { k: 'circle', cx: 10, cy: 38, r: 2, role: 'actual' }, { k: 'circle', cx: 38, cy: 38, r: 2, role: 'actual' },
    { k: 'circle', cx: 38, cy: 10, r: 1.6, role: 'hit' }, { k: 'circle', cx: 43, cy: 6, r: 1.6, role: 'hit' }, { k: 'circle', cx: 34, cy: 5, r: 1.6, role: 'hit' }, { k: 'circle', cx: 44, cy: 14, r: 1.6, role: 'hit' }, { k: 'circle', cx: 33, cy: 15, r: 1.6, role: 'hit' }], // (one corner scattered)
  cam_flip: () => [poly(box(12, 12, 36, 36), 'design'), P('M12 12 h8 M17 9 l3 3 l-3 3'), P('M12 36 h8 M17 33 l3 3 l-3 3'), P('M36 36 h8 M41 33 l3 3 l-3 3'), P('M36 12 h-8 M31 9 l-3 3 l3 3', 'hit')], // (one corner's arrow the other way)
  cam_step: () => [P('M4 32 H22 V16 H44'), { k: 'circle', cx: 22, cy: 24, r: 2.4, role: 'hit' }, P('M4 40 H44', 'design')], // (the start value jumps once)
  jig: () => [0, 1, 2, 3].flatMap((i): Mark[] => [poly(box(5 + i * 10, 10, 12 + i * 10, 38), 'actual'), P(`M${5 + i * 10} 24 h7`, 'hit')]), // (four bars · the same mark again)
};

// ── D · 3D indices: an oblique box — the bottom face (first layer) · the top face (last layer, tinted) moved by the index ──
const BOT: [number, number][] = [[10, 38], [30, 38], [38, 32], [18, 32]]; // (the first layer, seen obliquely)
const up = (pts: [number, number][], dy: number, f: (p: [number, number]) => [number, number] = (p) => p): [number, number][] => pts.map(([x, y]) => f([x, y - dy]));
const solid = (top: [number, number][], sides: Mark[] = []): Mark[] => {
  const edges = BOT.map((b, i) => P(`M${b[0]} ${b[1]} L${top[i][0]} ${top[i][1]}`, i === 3 ? 'design' : 'actual'));
  return [poly(BOT, 'actual'), ...(sides.length ? sides : edges), poly(top, 'fill'), poly(top, 'actual')];
};
const sh = (dx: number, dy = 0) => (p: [number, number]): [number, number] => [p[0] + dx, p[1] + dy];
const sc = (k: number) => (p: [number, number]): [number, number] => [24 + (p[0] - 24) * k, p[1]];
const SOLID: Record<string, Make> = {
  normal: () => solid(up(BOT, 26)),
  tilt: (l, s) => solid(up(BOT, 26, sh(s * 4 * A3(l)))),
  bow: (l, s) => { const t = up(BOT, 26), b = 5 * A3(l) * s; return solid(t, [P(`M10 38 Q${10 - b} 25 ${t[0][0]} ${t[0][1]}`), P(`M30 38 Q${30 - b} 25 ${t[1][0]} ${t[1][1]}`), P(`M38 32 Q${38 - b} 19 ${t[2][0]} ${t[2][1]}`), P(`M18 32 Q${18 - b} 19 ${t[3][0]} ${t[3][1]}`, 'design')]); },
  twist: (l, s) => { // (S7-191 §2: the top face turned in plan — a square plate seen obliquely (u across 20 · depth 20 drawn as +8, −6) —
    // by 0.3 rad a level step · the turn's arrow along its front edge (판 8))
    const th = s * 0.3 * A3(l), c = Math.cos(th), sn = Math.sin(th);
    const t = ([[0, 0], [20, 0], [20, 1], [0, 1]] as [number, number][]).map(([u, w]) => { const pu = u - 10, pv = (w - 0.5) * 20, ru = pu * c - pv * sn, rv = pu * sn + pv * c, w2 = rv / 20 + 0.5; return [20 + ru + 8 * w2, 12 - 6 * w2] as [number, number]; });
    const [a, b] = [t[0], t[1]], m = (q: number) => [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q + 4] as [number, number];
    const [p0, p1] = [m(0.15), m(0.85)], dir = s > 0 ? 1 : -1, [hx, hy] = dir > 0 ? p1 : p0, [bx, by] = dir > 0 ? p0 : p1, L = Math.hypot(hx - bx, hy - by) || 1, ux = (hx - bx) / L, uy = (hy - by) / L;
    return [...solid(t), P(`M${bx.toFixed(1)} ${by.toFixed(1)} Q24 ${((by + hy) / 2 + 3).toFixed(1)} ${hx.toFixed(1)} ${hy.toFixed(1)}`, 'hit'),
      P(`M${hx.toFixed(1)} ${hy.toFixed(1)} L${(hx - ux * 4 - uy * 2.5).toFixed(1)} ${(hy - uy * 4 + ux * 2.5).toFixed(1)} M${hx.toFixed(1)} ${hy.toFixed(1)} L${(hx - ux * 4 + uy * 2.5).toFixed(1)} ${(hy - uy * 4 - ux * 2.5).toFixed(1)}`, 'hit')]; },
  scale_drift: (l, s) => solid(up(BOT, 26, sc(1 + s * 0.22 * A3(l)))),
  scale_profile: (l, s) => { const t = up(BOT, 26), b = -s * 5 * A3(l); return solid(t, [P(`M10 38 Q${10 + b} 25 ${t[0][0]} ${t[0][1]}`), P(`M30 38 Q${30 - b} 25 ${t[1][0]} ${t[1][1]}`), P(`M38 32 Q${38 - b} 19 ${t[2][0]} ${t[2][1]}`), P(`M18 32 Q${18 + b} 19 ${t[3][0]} ${t[3][1]}`, 'design')]); }, // (sign: waist − · barrel +)
  zigzag: (l) => { const t = up(BOT, 26), a = 2.5 * A3(l); const z = (x0: number, y0: number, x1: number, y1: number, role: Role = 'actual') => P(`M${x0} ${y0} ` + [1, 2, 3, 4, 5].map((i) => `L${x0 + ((x1 - x0) * i) / 6 + (i % 2 ? a : -a)} ${y0 + ((y1 - y0) * i) / 6}`).join(' ') + ` L${x1} ${y1}`, role);
    return solid(t, [z(10, 38, t[0][0], t[0][1]), z(30, 38, t[1][0], t[1][1]), z(38, 32, t[2][0], t[2][1]), z(18, 32, t[3][0], t[3][1], 'design')]); },
  shear_drift: (l, s) => { const d = s * 3 * A3(l); return solid(up(BOT, 26).map((p, i) => [p[0] + (i < 2 ? d : -d), p[1]] as [number, number])); },
  anisotropy: (l, s) => solid(up(BOT, 26).map((p) => [24 + (p[0] - 24) * (1 + s * 0.2 * A3(l)), 9 + (p[1] - 9) * (1 - s * 0.25 * A3(l))] as [number, number])),
  periodic: (l) => { const t = up(BOT, 26), a = 2.2 * A3(l); const w = (x0: number, y0: number, x1: number, y1: number, role: Role = 'actual') => P(`M${x0} ${y0} Q${(x0 + x1) / 2 - a} ${y0 + (y1 - y0) * 0.25} ${(x0 + x1) / 2} ${(y0 + y1) / 2} T${x1} ${y1}`, role);
    return solid(t, [w(10, 38, t[0][0], t[0][1]), w(30, 38, t[1][0], t[1][1]), w(38, 32, t[2][0], t[2][1]), w(18, 32, t[3][0], t[3][1], 'design')]); },
  step: (l, s) => { const t = up(BOT, 26, sh(s * 4 * A3(l))), m = (a: [number, number], b: [number, number], role: Role = 'actual') => P(`M${a[0]} ${a[1]} L${a[0]} ${(a[1] + b[1]) / 2} L${b[0]} ${(a[1] + b[1]) / 2} L${b[0]} ${b[1]}`, role);
    return solid(t, [m(BOT[0], t[0]), m(BOT[1], t[1]), m(BOT[2], t[2]), m(BOT[3], t[3], 'design')]); },
  kink: (l, s) => { const t = up(BOT, 26, sh(s * 5 * A3(l))), k = (a: [number, number], b: [number, number], role: Role = 'actual') => P(`M${a[0]} ${a[1]} L${a[0]} ${(a[1] + b[1]) / 2} L${b[0]} ${b[1]}`, role);
    return solid(t, [k(BOT[0], t[0]), k(BOT[1], t[1]), k(BOT[2], t[2]), k(BOT[3], t[3], 'design')]); },
  overlap: (l) => { const d = 3 * A3(l); return [...solid(up(BOT, 26)), poly(up(BOT, 26).map(([x, y]) => [x + d, y - 1] as [number, number]), 'hit')]; }, // (the layers no longer over each other)
};

export const GLYPH_KEYS: Record<GlyphSet, string[]> = {
  shape: Object.keys(SHAPE_PATHS),
  mode: Object.keys(MODE),
  ph: Object.keys(PH),
  solid: Object.keys(SOLID),
};

/** The marks of one glyph (none: an unknown key — the caller draws nothing). */
export function glyphMarks(set: GlyphSet, key: string, level: Level = 2, sign: 1 | -1 = 1): Mark[] | null {
  if (set === 'shape') { const d = SHAPE_PATHS[key]; return d ? [P(d)] : null; }
  const f = (set === 'mode' ? MODE : set === 'ph' ? PH : SOLID)[key];
  return f ? f(level, sign) : null;
}

/** The level a percentile says (검토 걸음 0 §2: < 60 → 1 · 60 ~ 90 → 2 · ≥ 90 → 3) and the gauge's filled cells (⌈pct / 20⌉). */
export const levelOf = (pct: number | null | undefined): Level => (pct == null || !Number.isFinite(pct) ? 2 : pct >= 90 ? 3 : pct >= 60 ? 2 : 1);
export const gaugeOf = (pct: number | null | undefined): number | null => (pct == null || !Number.isFinite(pct) ? null : Math.max(0, Math.min(5, Math.ceil(pct / 20))));
/** The stroke for a drawn size (user units of the 48 grid — one value a size): under 20 px 3 · 24 ~ 32 2.2 · 48 2. */
export const strokeFor = (px: number) => (px < 20 ? 3 : px <= 32 ? 2.2 : 2);

/** The glyph on a canvas (the grids' heads — drawn, not DOM): at (x, y) top-left, `px` wide · colours given by the caller. */
export function drawGlyph(g: CanvasRenderingContext2D, set: GlyphSet, key: string, x: number, y: number, px: number, ink: { actual: string; design: string; hit: string; fill: string }, level: Level = 2): boolean {
  const marks = glyphMarks(set, key, level);
  if (!marks) return false;
  const k = px / 48, sw = strokeFor(px);
  g.save(); g.translate(x, y); g.scale(k, k); g.lineCap = 'round'; g.lineJoin = 'round';
  for (const m of marks) {
    const p = new Path2D();
    if (m.k === 'path') p.addPath(new Path2D(m.d));
    else if (m.k === 'circle') p.arc(m.cx, m.cy, m.r, 0, Math.PI * 2);
    else { m.pts.forEach(([a, b], i) => (i ? p.lineTo(a, b) : p.moveTo(a, b))); if (m.closed !== false) p.closePath(); }
    if (m.role === 'fill') { g.globalAlpha = 0.22; g.fillStyle = ink.fill; g.fill(p); g.globalAlpha = 1; continue; }
    g.setLineDash(m.role === 'design' ? [3, 3] : []); g.lineWidth = m.role === 'design' ? sw * 0.6 : sw;
    g.strokeStyle = m.role === 'design' ? ink.design : m.role === 'hit' ? ink.hit : ink.actual; g.stroke(p);
    if (m.role === 'hit' && m.k === 'circle') { g.fillStyle = ink.hit; g.fill(p); }
  }
  g.restore();
  return true;
}
