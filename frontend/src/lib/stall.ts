// "DB 응답 대기 중": a running job whose progress has not moved for STALL_S seconds (2-7). Pure tracker +
// a hook that re-renders every second while something runs.
import { useEffect, useRef, useState } from 'react';

export const STALL_S = 10;

/** What a cancel waits for, before the server says (the backend's Job.waiting_for — F11 (다): "DB 조회를 멈추는 중" only
 *  while the DB is asked). */
export function cancelWord(stage: string | null | undefined): string {
  switch (stage) {
    case 'connect': case 'preview': case 'fetch': return 'DB 조회를 멈추는 중';
    case 'save': return '저장을 마치는 중';
    case 'dedup': return '중복 검사를 멈추는 중';
    case 'normalize': return '정규화를 멈추는 중';
    case 'group': return '설비·제품 모델 단위 계산을 멈추는 중';
    case 'prepare': return '화면 준비를 멈추는 중';
    default: return '분석을 bar 단위로 멈추는 중';
  }
}

/** FEEDBACK_1127 F10 (나): what a stall means in each stage — "DB 응답 대기 중" only while the DB is asked (rc2 said it in
 *  every stage: saving · the duplicate check · the group step led the field to look at the DB). */
export function stallWord(stage: string | null | undefined): string {
  switch (stage) {
    case 'connect': case 'preview': case 'fetch': return 'DB 응답 대기 중';
    case 'dedup': return '중복 검사 중';
    case 'normalize': case 'compute': return '계산 중 (진행 없음)';
    case 'group': return '설비·제품 모델 단위 계산 중';
    case 'save': return '저장 중';
    case 'prepare': return '화면 준비 중';
    default: return '진행 없음';
  }
}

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
