// RC6 ANIMATION 2 · 3 · 7: the animation's model and drawing, apart from the window (tested alone). The playback is a
// sequence of steps (a bar's layer); a position is a fractional step. Values are "against the roll's first layer": the
// Datum of the roll's first bar (odd and even apart, 2.1), so a layer's square sits at the camera's design place + its
// move × the deviation factor. Between two layers the drawing joins the same parity's neighbours (7.1 rule 2 · 4); numbers
// shown are always a measured layer's (rule 3).
import type { FpLayers, FpLayersBar } from '../api';
import { CAM_COLORS, LAYER } from './palette';

export type Kind = 'raw' | 'actual' | 'rel';
export type Parity = 'all' | 'odd' | 'even';
export interface Seq { bar: Int32Array; k: Int32Array; n: number; barFirst: number[]; barLast: number[]; barOf: number[] }
export interface Span { from: [string, number]; to: [string, number] }

/** The playback's steps: every layer of the bars in order (the parity's only, NG bars left out unless asked), from the span. */
export function buildSeq(d: FpLayers, parity: Parity, ng: boolean, span: Span | null): Seq {
  const bar: number[] = [], k: number[] = [];
  let on = !span;
  d.bars.forEach((b, bi) => {
    if (b.ng && !ng) return;
    b.layer.forEach((L, ki) => {
      if (span && b.uid === span.from[0] && L >= span.from[1]) on = true;
      if (on && (parity === 'all' || (parity === 'odd') === b.odd[ki])) { bar.push(bi); k.push(ki); }
      if (span && b.uid === span.to[0] && L >= span.to[1]) on = false;
    });
    if (span && b.uid === span.to[0]) on = false; // (the span's last bar ends it — "to the end of bar Z" asks a layer past its last)
  });
  const barFirst: number[] = [], barLast: number[] = [], barOf: number[] = [];
  bar.forEach((b, i) => { if (i === 0 || bar[i - 1] !== b) { barFirst.push(i); barOf.push(b); } });
  barFirst.forEach((_f, j) => barLast.push(j + 1 < barFirst.length ? barFirst[j + 1] - 1 : bar.length - 1));
  return { bar: Int32Array.from(bar), k: Int32Array.from(k), n: bar.length, barFirst, barLast, barOf };
}

/** The reference of a bar: its roll's first bar's Datum (odd / even), 0 for the Datum-relative kind. */
export function refOf(d: FpLayers, kind: Kind): (bi: number, odd: boolean) => (number | null)[][] {
  const first = new Map<string, FpLayersBar>();
  for (const b of d.bars) if (!first.has(b.roll)) first.set(b.roll, b);
  const zero = d.cams.map(() => [0, 0]);
  return (bi, odd) => (kind === 'rel' ? zero : (odd ? first.get(d.bars[bi].roll)!.datum_odd : first.get(d.bars[bi].roll)!.datum_even));
}

/** A layer's move against the reference [camera][x, y] (µm); null where a camera has no value. */
export function moveAt(d: FpLayers, kind: Kind, ref: ReturnType<typeof refOf>, bi: number, ki: number): ([number, number] | null)[] {
  const b = d.bars[bi], v = b[kind][ki], r = ref(bi, b.odd[ki]);
  return d.cams.map((_, c) => (v?.[c]?.[0] == null || v[c][1] == null || r[c]?.[0] == null || r[c][1] == null ? null : [v[c][0]! - r[c][0]!, v[c][1]! - r[c][1]!]));
}

/** The bar's start (its Datum of the parity) against the reference — the same as the reference for Datum-relative. */
export function barStart(d: FpLayers, kind: Kind, ref: ReturnType<typeof refOf>, bi: number, odd: boolean): ([number, number] | null)[] {
  const b = d.bars[bi], r = ref(bi, odd), s = odd ? b.datum_odd : b.datum_even;
  return d.cams.map((_, c) => (kind === 'rel' ? [0, 0] : s[c]?.[0] == null || r[c]?.[0] == null ? null : [s[c][0]! - r[c][0]!, s[c][1]! - r[c][1]!]));
}

/** The position's drawn move: step i joined to the next layer of the same parity in the same bar (7.1 rule 2 · 4). */
export function moveBetween(d: FpLayers, kind: Kind, ref: ReturnType<typeof refOf>, seq: Seq, pos: number, smooth: boolean): ([number, number] | null)[] {
  const i = Math.max(0, Math.min(seq.n - 1, Math.floor(pos))), f = pos - i;
  const a = moveAt(d, kind, ref, seq.bar[i], seq.k[i]);
  if (!smooth || f <= 0) return a;
  const odd = d.bars[seq.bar[i]].odd[seq.k[i]];
  let j = i + 1;
  while (j < seq.n && seq.bar[j] === seq.bar[i] && d.bars[seq.bar[j]].odd[seq.k[j]] !== odd) j++;
  if (j >= seq.n || seq.bar[j] !== seq.bar[i]) return a;
  const b = moveAt(d, kind, ref, seq.bar[j], seq.k[j]);
  const t = f / (j - i); // (the fraction of the way to the same parity's next layer)
  return a.map((p, c) => (p && b[c] ? [p[0] + (b[c]![0] - p[0]) * t, p[1] + (b[c]![1] - p[1]) * t] : p));
}

/** The largest move over the playback (µm) — the [자동] factor (25 % of the half width) and the arrows' longest length.
 *  Robust: each camera's 99th percentile, then the median over the cameras — a few layers of an outlier bar, or one camera
 *  jumping (a middle camera re-zeroed in some bars, seen on the day data: 270 µm against 4 µm), would otherwise shrink
 *  every usual move to nothing. Those go past the edge (2.3 · 2.4 are about the playback's usual largest change). */
export function maxMove(d: FpLayers, kind: Kind, ref: ReturnType<typeof refOf>, seq: Seq): number {
  const per: number[][] = d.cams.map(() => []);
  const step = Math.max(1, Math.floor(seq.n / 4000));
  for (let i = 0; i < seq.n; i += step) moveAt(d, kind, ref, seq.bar[i], seq.k[i]).forEach((p, c) => { if (p) per[c].push(Math.max(Math.abs(p[0]), Math.abs(p[1]))); });
  const q = per.filter((v) => v.length).map((v) => { v.sort((a, b) => a - b); return v[Math.min(v.length - 1, Math.floor(0.99 * v.length))]; }).sort((a, b) => a - b);
  return q.length ? q[Math.floor((q.length - 1) / 2)] : 0;
}

/** 2.5 the afterimages by age n (1 = the newest … 10): alpha · dot radius · line width; "끝이 사라지게" spreads the ten steps over count. */
export function ageStyle(n: number, count = 10, fade = false): { a: number; r: number; w: number } {
  const m = fade && count > 0 ? 1 + ((n - 1) * 9) / Math.max(1, count - 1) : n;
  return { a: Math.max(0, 0.09 * (11 - m)), r: 5 - 0.25 * m, w: 1.7 - 0.09 * m };
}

export interface View { factor: number; zoom: number; tx: number; ty: number }
export interface Draw {
  ref: ([number, number] | null)[]; start: ([number, number] | null)[]; now: ([number, number] | null)[];
  startsAgo: ([number, number] | null)[][]; sameAgo: ([number, number] | null)[][]; trail: ([number, number] | null)[][];
  trailLine?: ([number, number] | null)[][]; // RC7 4-5: every layer of the trail (now → back), a line per corner fading in ten steps
  join: boolean; arrows: 'split' | 'one' | 'off'; maxUm: number; agePhase: number; flash: string | null; stopped: boolean; square: boolean;
  tag?: string; // RC7 4-4: "Bar5 · 132층" on the picture in every state (the line above can scroll away in a small window)
  modes?: boolean; // 2.6 the mode bars (the layer's move in the eight modes of the corner cameras)
  /** 5단계 차례 7 · 애니메이션 걸음 6: a 2판 window's colours by name (its theme) and its smallest text; none: as rc8 drew. */
  ink?: (name: string, old: string) => string; small?: number;
  /** U-200 '돌려 보기': where the turned camera's point is before the turn — a faint shadow (null: none for that camera). */
  ghost?: ([number, number] | null)[];
}

/** One frame on the canvas (7.1 rule 5: only drawing — no state, nothing allocated beyond the few points). */
export function draw(ctx: CanvasRenderingContext2D, W: number, H: number, d: FpLayers, v: View, s: Draw, hl: number | null): { pts: [number, number][]; ghost: [number, number][] } {
  const ink = s.ink ?? ((_n: string, old: string) => old);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const ax = Math.max(1, ...d.cams.map((c) => Math.abs(c.xy[0]))), by = Math.max(1, ...d.cams.map((c) => Math.abs(c.xy[1])));
  const half = Math.min(W, H) * 0.32 * v.zoom;
  const hx = half, hy = s.square ? half : half * Math.min(1.6, Math.max(0.4, by / ax));
  const cx = W / 2 + v.tx, cy = H / 2 + v.ty;
  const k = (hx / ax) * v.factor; // px per µm
  const order = d.cams.map((c, i) => [Math.atan2(c.xy[1], c.xy[0]), i] as const).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
  const at = (c: number, m: [number, number] | null): [number, number] | null => (m ? [cx + (d.cams[c].xy[0] / ax) * hx + m[0] * k, cy - (d.cams[c].xy[1] / by) * hy - m[1] * k] : null);
  const poly = (ms: ([number, number] | null)[], color: string, width: number, alpha: number, dash: number[] | null, dot: number, hollow: boolean, edge: boolean) => {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash ?? []);
    ctx.beginPath();
    let first = true;
    for (const c of [...order, order[0]]) { const p = at(c, ms[c]); if (!p) { first = true; continue; } if (first) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); first = false; }
    ctx.stroke(); ctx.setLineDash([]);
    for (const c of order) {
      const p = at(c, ms[c]); if (!p || dot <= 0) continue;
      ctx.beginPath(); ctx.arc(p[0], p[1], dot, 0, Math.PI * 2);
      if (hollow) { ctx.fillStyle = ink('chart-paper', '#fff'); ctx.fill(); ctx.stroke(); } else { ctx.fillStyle = color; ctx.fill(); if (edge) { ctx.lineWidth = 2; ctx.strokeStyle = ink('chart-paper', '#fff'); ctx.stroke(); } }
    }
    ctx.globalAlpha = 1;
  };
  const trails = (list: ([number, number] | null)[][], head: ([number, number] | null)[], color: string, dots: boolean) => {
    list.forEach((ms, j) => {
      const n = j + 1 - (1 - s.agePhase); // (the 0.25 s step to the next age, 2.5)
      const st = ageStyle(Math.max(0.0001, n));
      if (st.a <= 0) return;
      ctx.globalAlpha = st.a;
      if (dots) for (const c of order) { const p = at(c, ms[c]); if (p) { ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(1, st.r), 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); } }
      if (s.join) {  // the same camera's afterimages joined in age order; the line takes the older one's alpha · width
        const prev = j === 0 ? head : list[j - 1];
        ctx.strokeStyle = color; ctx.lineWidth = Math.max(0.5, st.w);
        for (const c of order) { const p = at(c, ms[c]), q = at(c, prev[c]); if (p && q) { ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); } }
      }
    });
    ctx.globalAlpha = 1;
  };
  if (!s.stopped && s.trailLine?.length) {  // RC7 4-5: a corner's past places joined, near = dark, far = faint (ten alpha steps)
    const ln = s.trailLine, n = ln.length;
    ctx.strokeStyle = LAYER.now; ctx.lineWidth = 1.5;
    for (const c of order) {  // (one path per alpha step: 4 corners × 10 strokes a frame, also at 480 층/초 × 2.5 s = 1200 points)
      for (let b = 0; b < 10; b++) {
        const i0 = Math.floor((b * n) / 10), i1 = Math.floor(((b + 1) * n) / 10);
        if (i1 <= i0) continue;
        ctx.globalAlpha = 0.85 * (1 - b / 10);
        ctx.beginPath();
        let prev = i0 === 0 ? at(c, s.now[c]) : at(c, ln[i0 - 1][c]), open = false;
        for (let i = i0; i < i1; i++) {
          const p = at(c, ln[i][c]);
          if (p && prev) { if (!open) { ctx.moveTo(prev[0], prev[1]); open = true; } ctx.lineTo(p[0], p[1]); } else open = false;
          prev = p;
        }
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }
  if (!s.stopped) {  // (stopped: no afterimages — ⏹ clears them)
    trails(s.startsAgo, s.start, LAYER.barStart, true);
    trails(s.sameAgo, s.now, LAYER.now, true);
    trails(s.trail, s.now, LAYER.now, false);
  }
  poly(s.ref, LAYER.ref, 1.2, 1, [5, 4], 4, true, false);
  poly(s.start, LAYER.barStart, 1.2, 1, null, 3, false, false);
  if (s.ghost) { // (U-200: the place before the turn — faint, hollow, dashed to where it is drawn now)
    ctx.globalAlpha = 0.35; ctx.strokeStyle = LAYER.now; ctx.lineWidth = 1.5;
    s.ghost.forEach((m, c) => { const p = at(c, m), q = at(c, s.now[c]); if (!p) return;
      ctx.setLineDash([3, 3]); if (q) { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); }
      ctx.setLineDash([]); ctx.beginPath(); ctx.arc(p[0], p[1], 6, 0, Math.PI * 2); ctx.stroke(); });
    ctx.globalAlpha = 1;
  }
  poly(s.now, LAYER.now, 2.5, 1, null, 6, false, true);
  // the arrows: at each corner, outside, DX across and DY up (2.4), against the longest change; under 5 % none
  if (s.arrows !== 'off' && s.maxUm > 0) {
    ctx.strokeStyle = LAYER.arrow; ctx.fillStyle = LAYER.arrow; ctx.lineWidth = 2;
    const L = Math.max(18, half * 0.28);
    const arrow = (x: number, y: number, dx: number, dy: number) => {
      const len = Math.hypot(dx, dy); if (len < 1) return;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx, y + dy); ctx.stroke();
      const ux = dx / len, uy = dy / len;
      ctx.beginPath(); ctx.moveTo(x + dx, y + dy); ctx.lineTo(x + dx - ux * 7 - uy * 4, y + dy - uy * 7 + ux * 4); ctx.lineTo(x + dx - ux * 7 + uy * 4, y + dy - uy * 7 - ux * 4); ctx.fill();
    };
    d.cams.forEach((cm, c) => {
      const m = s.now[c]; if (!m) return;
      const sx = Math.sign(cm.xy[0]) || 1, sy = Math.sign(cm.xy[1]) || 1;
      const ox = cx + (cm.xy[0] / ax) * hx + sx * 22, oy = cy - (cm.xy[1] / by) * hy - sy * 22;
      const fx = m[0] / s.maxUm, fy = m[1] / s.maxUm;
      if (s.arrows === 'one') { if (Math.hypot(fx, fy) >= 0.05) arrow(ox, oy, fx * L, -fy * L); return; }
      if (Math.abs(fx) >= 0.05) arrow(ox, oy, fx * L, 0);
      if (Math.abs(fy) >= 0.05) arrow(ox, oy, 0, -fy * L);
    });
  }
  // the camera names (the run chart's line colour of that camera), the stressed one ringed
  ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
  d.cams.forEach((cm, c) => {
    const sx = Math.sign(cm.xy[0]) || 1, sy = Math.sign(cm.xy[1]) || 1;
    const x = cx + (cm.xy[0] / ax) * hx + sx * 46, y = cy - (cm.xy[1] / by) * hy - sy * 40;
    const cc = cm.corner ?? ''; ctx.fillStyle = /^(TL|TR|BR|BL)$/.test(cc) ? ink(`baro-cam-${cc.toLowerCase()}`, CAM_COLORS[cc]) : CAM_COLORS[cc] ?? ink('chart-tick', '#5B6470');
    ctx.fillText(cm.name, x, y + 4);
    const p = at(c, s.now[c]);
    if (hl === c && p) { ctx.beginPath(); ctx.arc(p[0], p[1], 11, 0, Math.PI * 2); ctx.strokeStyle = ctx.fillStyle as string; ctx.lineWidth = 2; ctx.stroke(); }
  });
  if (s.modes) drawModes(ctx, H, d, s.now, s.maxUm, ink, s.small);
  if (s.flash) { ctx.font = 'bold 28px system-ui, sans-serif'; ctx.fillStyle = LAYER.now; ctx.globalAlpha = 0.8; ctx.fillText(s.flash, cx, cy + 10); ctx.globalAlpha = 1; }
  if (s.tag) { ctx.save(); ctx.font = 'bold 14px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = ink('chart-label', '#1C1F24'); ctx.fillText(s.tag, 10, 8); ctx.restore(); }
  return { pts: s.now.map((m, c) => at(c, m) ?? [-1e6, -1e6]), ghost: (s.ghost ?? []).map((m, c) => at(c, m) ?? [-1e6, -1e6]) };
}

const MODE_LABEL = ['MD', 'CD', 'Δx', 'Δy', '회전', '전단', '사X', '사Y']; // (이동 MD · 이동 CD · 간격 Δx · Δy · 회전 · 전단 · 사다리꼴 X · Y)
/** 2.6 the mode bars: the layer's move in the eight modes of the four corner cameras (the roll-trend analyzer's — Tx = mean
 *  DX, Sx = mean ξ·DX …, rot = By − Ax, shear = Ax + By), against the playback's largest move; bottom left. */
export function modesOf(d: FpLayers, now: ([number, number] | null)[]): number[] | null {
  const c = d.cams.map((cm, i) => ({ cm, m: now[i] })).filter((x) => x.cm.corner && x.cm.corner !== 'mid' && x.m);
  if (c.length !== 4) return null;
  const mean = (f: (x: typeof c[number]) => number) => c.reduce((a, x) => a + f(x), 0) / 4;
  const xi = (x: typeof c[number]) => Math.sign(x.cm.xy[0]) || 1, eta = (x: typeof c[number]) => Math.sign(x.cm.xy[1]) || 1;
  const Ax = mean((x) => eta(x) * x.m![0]), By = mean((x) => xi(x) * x.m![1]);
  return [mean((x) => x.m![0]), mean((x) => x.m![1]), mean((x) => xi(x) * x.m![0]), mean((x) => eta(x) * x.m![1]), By - Ax, Ax + By,
    mean((x) => xi(x) * eta(x) * x.m![0]), mean((x) => xi(x) * eta(x) * x.m![1])];
}

function drawModes(ctx: CanvasRenderingContext2D, H: number, d: FpLayers, now: ([number, number] | null)[], maxUm: number, ink: (name: string, old: string) => string, small?: number) {
  const m = modesOf(d, now);
  if (!m || maxUm <= 0) return;
  const x0 = 12, y0 = H - 12, w = 24, h = 34;
  ctx.font = `${small ?? 9}px system-ui, sans-serif`; ctx.textAlign = 'center';
  ctx.fillStyle = ink('chart-tick', '#5B6470'); ctx.fillText(`모드 (막대 끝 = ${maxUm.toFixed(1)} µm)`, x0 + 4 * (w + 4), y0 - 2 * h - 8);
  ctx.strokeStyle = '#C8CDD3'; ctx.beginPath(); ctx.moveTo(x0, y0 - h - 10); ctx.lineTo(x0 + 8 * (w + 4), y0 - h - 10); ctx.stroke();
  m.forEach((v, i) => {
    const bh = Math.max(-h, Math.min(h, (v / maxUm) * h)), x = x0 + i * (w + 4);
    ctx.fillStyle = LAYER.now; ctx.globalAlpha = 0.8;
    ctx.fillRect(x, y0 - h - 10 - Math.max(0, bh), w, Math.abs(bh));
    ctx.globalAlpha = 1; ctx.fillStyle = ink('chart-tick', '#5B6470');
    ctx.fillText(MODE_LABEL[i], x + w / 2, y0);
  });
}
