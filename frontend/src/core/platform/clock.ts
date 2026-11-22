// The one place that gives act times (review S3-23): never twice the same, never back in time inside this window —
// at = max(now, the last time given + 1). A PC clock set back, or two acts in one millisecond, cannot make a window's
// own act lose to its previous one.
export type Clock = { tick(): number; seen(at: number): void };

export function makeClock(now: () => number = Date.now): Clock {
  let last = 0;
  return {
    tick() { last = Math.max(now(), last + 1); return last; },
    /** A time this window has seen (another window's act): the next tick comes after it. */
    seen(at) { if (at > last) last = at; },
  };
}
