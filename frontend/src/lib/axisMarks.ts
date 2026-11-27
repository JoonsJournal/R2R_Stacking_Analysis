// The layer axis' marks (U-130 · 5단계 차례 7 걸음 2 — S5_차례7_걸음0 §2): one part the FP charts (and the layer heat map —
// 차례 7's window) share. Kinds of mark: now 'pause' only (a layer laid ≥ 5 × the bar's usual interval and ≥ 30 s after the
// one before — the server's rule); the late layers (≥ 3 ×) are told in the layer's tooltip, not drawn. More kinds come
// with the alarms (U-132).
export interface LateLayer { layer: number; dt: number; ratio: number; pause: boolean }
export type MarkKind = 'pause';

/** uid → its late layers (from GET /equipments/{eq}/stacktime's `late_at`). */
export function lateOf(bars: { uid: string; late_at?: [number, number, number, boolean][] }[] | null | undefined): Map<string, LateLayer[]> {
  const m = new Map<string, LateLayer[]>();
  for (const b of bars ?? []) if (b.late_at?.length) m.set(b.uid, b.late_at.map(([layer, dt, ratio, pause]) => ({ layer, dt, ratio, pause })));
  return m;
}

/** The tooltip's line for a late layer: "앞 층 +42초 (보통의 7배)" — a pause says so. */
export function lateLine(l: LateLayer | undefined, w: (key: string, slots: Record<string, string | number>, old: string) => string): string | null {
  if (!l) return null;
  const dt = Math.round(l.dt), k = Math.round(l.ratio * 10) / 10;
  return l.pause ? w('baro.axis.pause', { dt, k }, `멈춤 — 앞 층 +${dt}초 (보통의 ${k}배)`) : w('baro.axis.late', { dt, k }, `앞 층 +${dt}초 (보통의 ${k}배)`);
}

/** Draw the pause marks along a row's top: a small ▼ at each pause's x (null: off the axis). Returns how many. */
export function drawPauseMarks(ctx: CanvasRenderingContext2D, xs: (number | null)[], color: string): number {
  let n = 0;
  ctx.save(); ctx.fillStyle = color;
  for (const x of xs) {
    if (x == null || !Number.isFinite(x)) continue;
    ctx.beginPath(); ctx.moveTo(x - 3.5, 1); ctx.lineTo(x + 3.5, 1); ctx.lineTo(x, 7); ctx.closePath(); ctx.fill(); n++;
  }
  ctx.restore();
  return n;
}
