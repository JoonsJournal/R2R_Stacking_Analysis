// Period brush logic (pure): naive local wall-clock times, px ↔ time, bin snapping, drag bounds.
// StackTime and <input type="datetime-local"> carry no time zone: they are handled as local
// wall-clock values everywhere (never toISOString / UTC), and the API gets "YYYY-MM-DDTHH:mm:ss".

const pad = (n: number) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD[T ]HH:mm[:ss[.ffffff]]' → ms of that local wall-clock time (no zone conversion). */
export function parseLocal(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?/.exec(s);
  if (!m) return NaN;
  const ms = m[7] ? Math.round(Number(`0.${m[7]}`) * 1000) : 0;
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], m[6] ? +m[6] : 0, ms).getTime();
}

/** ms → 'YYYY-MM-DDTHH:mm:ss' (local wall clock, seconds truncated). */
export function formatLocal(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** ms → value of <input type="datetime-local"> ('YYYY-MM-DDTHH:mm'). */
export const toInputValue = (t: number) => formatLocal(t).slice(0, 16);

export interface BrushAxis { t0: number; t1: number; binMs: number; width: number; pad: number }
export type Range = [number, number]; // [lo, hi) — hi exclusive
export type DragKind = 'new' | 'move' | 'lo' | 'hi';

export function timeToPx(a: BrushAxis, t: number): number {
  return a.pad + ((t - a.t0) / Math.max(1, a.t1 - a.t0)) * (a.width - 2 * a.pad);
}

export function pxToTime(a: BrushAxis, px: number): number {
  const f = (px - a.pad) / Math.max(1, a.width - 2 * a.pad);
  return a.t0 + Math.max(0, Math.min(1, f)) * (a.t1 - a.t0);
}

/** Nearest bin edge (t0 + k·bin) inside [t0, t1]; `on = false` (Alt held) keeps t. */
export function snap(a: BrushAxis, t: number, on = true): number {
  const c = Math.max(a.t0, Math.min(a.t1, t));
  if (!on) return c;
  return Math.max(a.t0, Math.min(a.t1, a.t0 + Math.round((c - a.t0) / a.binMs) * a.binMs));
}

/** What a pointer-down at px grabs: a handle (± tol px), the inside of the range, or nothing. */
export function hitKind(a: BrushAxis, r: Range | null, px: number, tol = 6): DragKind {
  if (!r) return 'new';
  const lo = timeToPx(a, r[0]), hi = timeToPx(a, r[1]);
  if (Math.abs(px - lo) <= tol && Math.abs(px - lo) <= Math.abs(px - hi)) return 'lo';
  if (Math.abs(px - hi) <= tol) return 'hi';
  return px > lo && px < hi ? 'move' : 'new';
}

/** Width at least one bin, kept inside [t0, t1]. */
function minWidth(a: BrushAxis, lo: number, hi: number, anchor: 'lo' | 'hi'): Range {
  const w = Math.min(a.binMs, a.t1 - a.t0);
  if (hi - lo >= w) return [lo, hi];
  if (anchor === 'lo') {
    hi = lo + w;
    if (hi > a.t1) { hi = a.t1; lo = hi - w; }
  } else {
    lo = hi - w;
    if (lo < a.t0) { lo = a.t0; hi = lo + w; }
  }
  return [lo, hi];
}

/** Range while dragging: `start` = range at pointer-down, t0Drag = time at pointer-down, t = now. */
export function dragRange(a: BrushAxis, kind: DragKind, start: Range | null, tDown: number, t: number, snapOn = true): Range {
  if (kind === 'new' || !start) {
    const p = snap(a, Math.min(tDown, t), snapOn), q = snap(a, Math.max(tDown, t), snapOn);
    return minWidth(a, p, q, t >= tDown ? 'lo' : 'hi');
  }
  const [lo, hi] = start;
  if (kind === 'lo') {
    const x = Math.min(snap(a, t, snapOn), hi - Math.min(a.binMs, a.t1 - a.t0));
    return [Math.max(a.t0, x), hi];
  }
  if (kind === 'hi') {
    const x = Math.max(snap(a, t, snapOn), lo + Math.min(a.binMs, a.t1 - a.t0));
    return [lo, Math.min(a.t1, x)];
  }
  const w = hi - lo;
  let n = lo + (t - tDown);
  if (snapOn) n = a.t0 + Math.round((n - a.t0) / a.binMs) * a.binMs;
  n = Math.max(a.t0, Math.min(a.t1 - w, n));
  return [n, n + w];
}

/** URL / API bounds of a range: from = lo, to = hi − 1 s (inclusive end). Full axis → no filter. */
export function rangeToQuery(a: BrushAxis, r: Range): [string | null, string | null] {
  if (r[0] <= a.t0 && r[1] >= a.t1) return [null, null];
  return [formatLocal(r[0]), formatLocal(r[1] - 1000)];
}

/** Range from URL bounds (inverse of rangeToQuery; missing ends = axis ends). */
export function queryToRange(a: BrushAxis, from: string | null, to: string | null): Range {
  const lo = from ? parseLocal(from) : a.t0;
  const hi = to ? parseLocal(to) + 1000 : a.t1;
  return [lo, hi];
}
