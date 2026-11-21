import type { WaitSummary } from '../api';

/** E5a: "대기 n회 · 총 n초 · 주된 원인 …" of a load (null when it never waited with a cause). */
export const waitText = (s: WaitSummary | null | undefined) =>
  !s || !s.n ? null : `대기 ${s.n}회 · 총 ${s.total_s}초${s.main ? ` · 주된 원인 ${s.main}` : ''}`;
