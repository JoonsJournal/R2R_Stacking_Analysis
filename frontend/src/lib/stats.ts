// Small numeric helpers for the UI (smoothing, fits, cumulative indices during animation).

export type Pt = [number, number];

export function movingAvg(y: ArrayLike<number>, w: number): Float64Array {
  const n = y.length;
  const out = new Float64Array(n);
  const h = Math.floor(w / 2);
  let s = 0;
  let lo = 0;
  let hi = -1;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - h);
    const b = Math.min(n - 1, i + h);
    while (hi < b) s += y[++hi];
    while (lo < a) s -= y[lo++];
    out[i] = s / (b - a + 1);
  }
  return out;
}

export function linfit(x: ArrayLike<number>, y: ArrayLike<number>): { slope: number; intercept: number } {
  const n = x.length;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let i = 0; i < n; i++) { sx += x[i]; sy += y[i]; sxx += x[i] * x[i]; sxy += x[i] * y[i]; }
  const d = n * sxx - sx * sx;
  const slope = d ? (n * sxy - sx * sy) / d : 0;
  return { slope, intercept: (sy - slope * sx) / n };
}

function solve3(A: number[][], b: number[]): number[] {
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < 3; c++) {
    let p = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    if (Math.abs(M[c][c]) < 1e-300) return [0, 0, 0];
    for (let r = 0; r < 3; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k < 4; k++) M[r][k] -= f * M[c][k];
    }
  }
  return [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]];
}

/** Quadratic fit y ≈ c0 + c1 x + c2 x² from power sums S[p] = Σx^p (p=0..4), T[p] = Σx^p y (p=0..2). */
function quadFromSums(S: number[], T: number[]): number[] {
  return solve3([[S[0], S[1], S[2]], [S[1], S[2], S[3]], [S[2], S[3], S[4]]], [T[0], T[1], T[2]]);
}

export function quadfit(x: ArrayLike<number>, y: ArrayLike<number>): number[] {
  const S = [0, 0, 0, 0, 0], T = [0, 0, 0];
  for (let i = 0; i < x.length; i++) {
    let p = 1;
    for (let k = 0; k < 5; k++) { S[k] += p; if (k < 3) T[k] += p * y[i]; p *= x[i]; }
  }
  return quadFromSums(S, T);
}

export function polyArea(poly: Pt[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}

/** Sutherland–Hodgman clip of `subject` by convex polygon `clip` (both CCW or both CW). */
export function clipConvex(subject: Pt[], clip: Pt[]): Pt[] {
  let out = subject;
  const sgn = Math.sign(signedArea(clip)) || 1;
  for (let i = 0; i < clip.length && out.length; i++) {
    const A = clip[i];
    const B = clip[(i + 1) % clip.length];
    const inside = (p: Pt) => sgn * ((B[0] - A[0]) * (p[1] - A[1]) - (B[1] - A[1]) * (p[0] - A[0])) >= 0;
    const inter = (p: Pt, q: Pt): Pt => {
      const a1 = B[1] - A[1], b1 = A[0] - B[0], c1 = a1 * A[0] + b1 * A[1];
      const a2 = q[1] - p[1], b2 = p[0] - q[0], c2 = a2 * p[0] + b2 * p[1];
      const det = a1 * b2 - a2 * b1;
      return det ? [(b2 * c1 - b1 * c2) / det, (a1 * c2 - a2 * c1) / det] : p;
    };
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const P = input[j];
      const Q = input[(j + 1) % input.length];
      if (inside(Q)) {
        if (!inside(P)) out.push(inter(P, Q));
        out.push(Q);
      } else if (inside(P)) out.push(inter(P, Q));
    }
  }
  return out;
}

function signedArea(poly: Pt[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

export interface Cumulative {
  tilt100: Float64Array; // µm/100 layers
  bow: Float64Array; // µm
  parity: Float64Array; // µm, ‖mean(even t) − mean(odd t)‖ (Parity offset error, no trend removal)
  scaleProfile: Float64Array; // ppm, mid − ends (waist < 0)
  overlap: Float64Array; // ratio
}

/**
 * Prefix (layers 0..k) versions of the main indices for the stacking animation.
 * Approximations of the engine definitions (see docs/D2_shape_index_spec.md):
 * parity uses plain even/odd means of c(z) instead of the trend-adjusted joint fit.
 */
export function cumulativeIndices(z: number[], tx: number[], ty: number[], s: number[], quads: Pt[][], nominalArea: number): Cumulative {
  const n = z.length;
  const res: Cumulative = {
    tilt100: new Float64Array(n), bow: new Float64Array(n), parity: new Float64Array(n),
    scaleProfile: new Float64Array(n), overlap: new Float64Array(n),
  };
  const z0 = z[0];
  const S = [0, 0, 0, 0, 0];
  const TX = [0, 0, 0], TY = [0, 0, 0], TS = [0, 0, 0];
  const ev = [0, 0, 0], od = [0, 0, 0]; // count, Σtx, Σty for even / odd layers
  let inter: Pt[] = quads[0];
  for (let k = 0; k < n; k++) {
    const x = z[k] - z0;
    let p = 1;
    for (let q = 0; q < 5; q++) {
      S[q] += p;
      if (q < 3) { TX[q] += p * tx[k]; TY[q] += p * ty[k]; TS[q] += p * s[k]; }
      p *= x;
    }
    const acc = z[k] % 2 === 0 ? ev : od;
    acc[0] += 1; acc[1] += tx[k]; acc[2] += ty[k];
    res.parity[k] = ev[0] && od[0] ? Math.hypot(ev[1] / ev[0] - od[1] / od[0], ev[2] / ev[0] - od[2] / od[0]) : NaN;
    if (k > 0) {
      inter = inter.length ? clipConvex(inter, quads[k]) : inter;
    }
    res.overlap[k] = inter.length ? polyArea(inter) / nominalArea : 0;
    if (k >= 2) {
      const d = S[0] * S[2] - S[1] * S[1];
      const gx = d ? (S[0] * TX[1] - S[1] * TX[0]) / d : 0;
      const gy = d ? (S[0] * TY[1] - S[1] * TY[0]) / d : 0;
      res.tilt100[k] = Math.hypot(gx, gy) * 100;
      const span = z[k] - z0 + 1;
      const half = (z[k] - z0) / 2;
      if (k >= 4) {
        const cx = quadFromSums(S, TX), cy = quadFromSums(S, TY), cs = quadFromSums(S, TS);
        res.bow[k] = Math.hypot(cx[2], cy[2]) * (span / 2) ** 2;
        res.scaleProfile[k] = -cs[2] * half * half;
      }
    }
  }
  return res;
}
