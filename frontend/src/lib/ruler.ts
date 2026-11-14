// ④ 3D deviation magnification (PLAN I5): the display square is not to scale (its size is apart from the
// physical design size), so the deviations are magnified ×X and a ruler gives their real size.

/** Default magnification: the largest corner deviation of the bar becomes ~15 % of the display square's
 *  width (whole number, 1…500); 1 when the bar does not move. */
export function autoExaggeration(maxDevUm: number, widthUm: number, share = 0.15): number {
  if (!(maxDevUm > 0) || !(widthUm > 0)) return 1;
  return Math.min(500, Math.max(1, Math.round((share * widthUm) / maxDevUm)));
}

/** Largest |d| over the four corners and all layers (µm). */
export function maxDeviation(d: Record<string, number[]>): number {
  let m = 0;
  for (const c of ['l1', 'l2', 'l3', 'l4']) {
    const xs = d[`${c}_x`] ?? [], ys = d[`${c}_y`] ?? [];
    for (let k = 0; k < xs.length; k++) {
      const v = Math.hypot(xs[k], ys[k]);
      if (Number.isFinite(v) && v > m) m = v;
    }
  }
  return m;
}

/** Ruler length (µm): the 1·2·5×10ⁿ value whose magnified length is closest to 15 % of the square's width. */
export function rulerUm(X: number, widthUm: number): number {
  const target = (0.15 * widthUm) / Math.max(X, 1e-9);
  const p = 10 ** Math.floor(Math.log10(target));
  let best = p;
  for (const m of [1, 2, 5, 10]) if (Math.abs(Math.log(m * p / target)) < Math.abs(Math.log(best / target))) best = m * p;
  return best;
}

export function fmtUm(um: number): string {
  return um >= 1000 ? `${um / 1000} mm` : um >= 1 ? `${um} µm` : `${Number(um.toPrecision(2))} µm`;
}
