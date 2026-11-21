// ③ 층 히트맵의 가공 (PLAN C7 · C8): a roll's grid (v[pos · L + row], NaN = no value)
//   C8 이웃 bar 차이: each bar minus the bar before it, layer by layer
//   C7 모양 × 크기: v ≈ u_row · s_pos (one common layer shape u, one size per bar s) + the rest — the best rank-1
//      fit over the cells that have a value (alternating least squares); explained = 1 − Σ rest² / Σ v²
export function barDiff(v: Float32Array, nCols: number, L: number): Float32Array {
  const out = new Float32Array(v.length).fill(NaN);
  for (let p = 1; p < nCols; p++) {
    for (let r = 0; r < L; r++) {
      const a = v[(p - 1) * L + r], b = v[p * L + r];
      if (Number.isFinite(a) && Number.isFinite(b)) out[p * L + r] = b - a;
    }
  }
  return out;
}

export interface Rank1 { fit: Float32Array; rest: Float32Array; shape: number[]; size: number[]; explained: number | null }

export function rank1(v: Float32Array, nCols: number, L: number, iters = 60): Rank1 {
  const ok = (p: number, r: number) => Number.isFinite(v[p * L + r]);
  // start: u = the layer means, scaled to |u| max 1
  let u = Array.from({ length: L }, (_, r) => {
    let s = 0, n = 0;
    for (let p = 0; p < nCols; p++) if (ok(p, r)) { s += v[p * L + r]; n++; }
    return n ? s / n : 0;
  });
  if (u.every((x) => x === 0)) u = u.map(() => 1);
  let s = new Array<number>(nCols).fill(0);
  for (let it = 0; it < iters; it++) {
    for (let p = 0; p < nCols; p++) {  // each bar's size given the shape
      let num = 0, den = 0;
      for (let r = 0; r < L; r++) if (ok(p, r)) { num += u[r] * v[p * L + r]; den += u[r] * u[r]; }
      s[p] = den > 0 ? num / den : NaN;
    }
    for (let r = 0; r < L; r++) {  // the shape given the sizes
      let num = 0, den = 0;
      for (let p = 0; p < nCols; p++) if (ok(p, r) && Number.isFinite(s[p])) { num += s[p] * v[p * L + r]; den += s[p] * s[p]; }
      u[r] = den > 0 ? num / den : 0;
    }
    const m = Math.max(...u.map(Math.abs)) || 1;
    u = u.map((x) => x / m);
    s = s.map((x) => x * m);
  }
  const fit = new Float32Array(v.length).fill(NaN), rest = new Float32Array(v.length).fill(NaN);
  let ss = 0, sr = 0;
  for (let p = 0; p < nCols; p++) {
    for (let r = 0; r < L; r++) {
      if (!ok(p, r) || !Number.isFinite(s[p])) continue;
      const f = u[r] * s[p], x = v[p * L + r];
      fit[p * L + r] = f; rest[p * L + r] = x - f;
      ss += x * x; sr += (x - f) * (x - f);
    }
  }
  return { fit, rest, shape: u, size: s, explained: ss > 0 ? 1 - sr / ss : null };
}

// C5 세로축 전환: the same values with the rows = minutes since the bar's first layer (L bins of maxT / L), and how
// much of the pattern each axis explains — R² = Σ over rows n_r (mean_r − mean)² / Σ (v − mean)² (the row means as
// the model). The axis with the larger R² explains the pattern better.
export function toTimeGrid(v: Float32Array, nCols: number, L: number, tmin: (p: number, r: number) => number | null, maxT: number): Float32Array {
  const sum = new Float64Array(nCols * L), n = new Uint32Array(nCols * L);
  const w = maxT > 0 ? maxT / L : 1;
  for (let p = 0; p < nCols; p++) {
    for (let r = 0; r < L; r++) {
      const x = v[p * L + r], t = tmin(p, r);
      if (!Number.isFinite(x) || t == null || !Number.isFinite(t)) continue;
      const b = Math.min(L - 1, Math.max(0, Math.floor(t / w)));
      sum[p * L + b] += x; n[p * L + b]++;
    }
  }
  const out = new Float32Array(nCols * L).fill(NaN);
  for (let i = 0; i < out.length; i++) if (n[i]) out[i] = sum[i] / n[i];
  return out;
}

export function rowR2(grids: Float32Array[], nCols: number, L: number): number | null {
  const s = new Float64Array(L), c = new Uint32Array(L);
  let tot = 0, cnt = 0;
  for (const v of grids) for (let p = 0; p < nCols; p++) for (let r = 0; r < L; r++) {
    const x = v[p * L + r];
    if (Number.isFinite(x)) { s[r] += x; c[r]++; tot += x; cnt++; }
  }
  if (cnt < 3) return null;
  const g = tot / cnt;
  let ssT = 0, ssB = 0;
  for (const v of grids) for (let p = 0; p < nCols; p++) for (let r = 0; r < L; r++) {
    const x = v[p * L + r];
    if (Number.isFinite(x)) ssT += (x - g) ** 2;
  }
  for (let r = 0; r < L; r++) if (c[r]) ssB += c[r] * (s[r] / c[r] - g) ** 2;
  return ssT > 0 ? ssB / ssT : null;
}
