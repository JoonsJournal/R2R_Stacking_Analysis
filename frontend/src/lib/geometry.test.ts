// [XY 맞춤] solved on the actual projection of the bar (no ±Dmax symmetry, no √2 iso factor).
import { describe, expect, it } from 'vitest';
import type { LayerSeries } from '../api';
import {
  fitExaggeration, heightLimited, leverArms, projectedExtent, solveExaggeration, stackPoints, type ViewName,
} from './geometry';

const N = 400, A = 5000, B = 5000, PITCH = 30 * 2 * A / 1000 / N / 10; // display default: height = 3 × width
const arms = leverArms(A, B);

/** Every corner drifts one way only: +x by up to `dx` µm and +y by up to `dy` µm at the top layer. */
function tiltedBar(dx: number, dy: number): LayerSeries {
  const z = Array.from({ length: N }, (_, i) => i + 1);
  const ramp = (m: number) => z.map((k) => (m * (k - 1)) / (N - 1));
  const d: Record<string, number[]> = {};
  for (const c of ['l1', 'l2', 'l3', 'l4']) { d[`${c}_x`] = ramp(dx); d[`${c}_y`] = ramp(dy); }
  const zero = z.map(() => 0);
  return { layer_idx: z, d, tx: ramp(dx), ty: ramp(dy), theta: zero, gamma: zero, sx: zero, sy: zero, residual: zero,
    outlier_corner: zero.map(() => -1), grade: null };
}
const panel = { W: 272, H: 547, padTop: 62, padBottom: 44, margin: 0.08 };
const VIEWS: ViewName[] = ['front', 'side', 'top', 'iso'];

describe('fitExaggeration (actual projection)', () => {
  const bar = tiltedBar(60, 15); // like SK07 Bar4: 15 µm/100 layers along MD, one-sided

  it('one-sided tilt allows a larger X than the symmetric ±Dmax assumption (front view)', () => {
    const X = solveExaggeration(bar, arms, PITCH, null, 'front', panel)!;
    // symmetric assumption: width = 2(a + X·Dmax), height = stack height
    const h = projectedExtent(stackPoints(bar, arms, 1, PITCH), 'front').h;
    const allowed = (panel.W * h) / ((1 + 2 * panel.margin) * (panel.H - panel.padTop - panel.padBottom));
    const Xsym = (allowed - (2 * A) / 1000) / ((2 * 60) / 1000);
    expect(X).toBeGreaterThan(Xsym * 1.5);
  });

  for (const view of VIEWS) {
    it(`${view}: the solved X is the largest that keeps the fit height-limited; re-projection hits the allowed width`, () => {
      const X = solveExaggeration(bar, arms, PITCH, null, view, panel)!;
      expect(X).toBeGreaterThanOrEqual(1);
      expect(X).toBeLessThanOrEqual(500);
      // X = 1: even the least exaggeration cannot be height-limited in this view (e.g. top view of a
      // square footprint in a tall panel) → clamped to the lower bound
      if (X > 1) expect(heightLimited(bar, arms, X, PITCH, null, view, panel)).toBe(true);
      else expect(heightLimited(bar, arms, 1, PITCH, null, view, panel)).toBe(false);
      if (X > 1 && X < 500) {
        expect(heightLimited(bar, arms, X * 1.01, PITCH, null, view, panel)).toBe(false);
        const { w, h } = projectedExtent(stackPoints(bar, arms, X, PITCH), view);
        const allowedW = (panel.W * h) / ((1 + 2 * panel.margin) * (panel.H - panel.padTop - panel.padBottom));
        expect(w).toBeCloseTo(allowedW, 2);
      }
      const rounded = fitExaggeration(bar, arms, PITCH, null, view, panel);
      expect(rounded).toBeLessThanOrEqual(X);
      expect(String(rounded).replace(/^0\.0*|\./g, '').replace(/0+$/, '').length).toBeLessThanOrEqual(2);
    });
  }

  it('true-scale parity offset widens the footprint → smaller X', () => {
    const po = { even: [-1100, 0], odd: [0, 0] };
    expect(solveExaggeration(bar, arms, PITCH, po, 'front', panel)!).toBeLessThan(solveExaggeration(bar, arms, PITCH, null, 'front', panel)!);
  });

  it('no deviation keeps ×200', () => {
    expect(fitExaggeration(tiltedBar(0, 0), arms, PITCH, null, 'iso', panel)).toBe(200);
  });
});
