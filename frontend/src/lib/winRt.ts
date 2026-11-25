// v0.7 2판 4단계 차례 4 걸음 7 (UI_05 1.3 #22 · 23 · ARCH_04): the roll trend and the diagnosis under the analysis
// condition, as a chart body reads them. In the old frame there is no host: the shared condition (`rtCond`) and its
// reads (`useDiagnosis`) as they were. In the 2판 frame the window gives them: the condition is its sync group's options
// (`rtOut` · `rtPick`), the trend and the diagnosis are questions of the frame's store (their waiting said by the frame).
import { createContext, useContext, type ReactNode } from 'react';
import type { Diagnosis, RollTrend } from '../api';
import type { RtCond } from '../store';
import { dropBars, setRtCond, useDiagnosis } from './rollTrend';

export type WinRt = {
  d: RollTrend | null; cond: RtCond; outliers: Set<string>; diag: Diagnosis | null; diagErr: string | null; diagRetry: () => void;
  set: (c: Partial<RtCond>) => void; drop: (uids: string[]) => void;
  /** 5단계 차례 5: the trend's own failure · its retry (롤 경향's waiting line — the old frame: useDiagnosis's). */
  err?: string | null; retry?: () => void;
  /** The frame's words while the diagnosis is not there (a 2판 window — null: none, or the old frame's own line). */
  diagSay: ReactNode;
};
export const WinRtContext = createContext<WinRt | null>(null);

export function useWinRt(eq: string, product: string | null, rolls: string[]): WinRt {
  const host = useContext(WinRtContext);
  const own = useDiagnosis(eq, product, rolls, !host);
  if (host) return host;
  return { d: own.d, cond: own.cond, outliers: own.outliers, diag: own.diag, diagErr: own.diagErr, diagRetry: own.diagRetry, set: setRtCond, drop: dropBars, diagSay: null, err: own.err, retry: own.retry };
}
