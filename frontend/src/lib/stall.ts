// "DB 응답 대기 중": a running job whose progress has not moved for STALL_S seconds (2-7). Pure tracker +
// a hook that re-renders every second while something runs.
import { useEffect, useRef, useState } from 'react';

export const STALL_S = 10;

/** Seconds since `value` last changed (0 when it just changed or nothing runs). */
export function stalledFor(prev: { value: string; since: number } | null, value: string, now: number): { value: string; since: number } {
  return prev && prev.value === value ? prev : { value, since: now };
}

export function useStall(value: string | null, running: boolean): number {
  const mark = useRef<{ value: string; since: number } | null>(null);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  if (!running || value == null) { mark.current = null; return 0; }
  mark.current = stalledFor(mark.current, value, Date.now());
  return (Date.now() - mark.current.since) / 1000;
}
