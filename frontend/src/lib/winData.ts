// v0.7 2판 4단계 차례 4 걸음 7 (ARCH_05 6.9 ⑤ · ARCH_04 6.1): a chart body's big answer given by its window — the window
// says the question and the frame's one store asks (one question once, kept with its stamp, its waiting said by the
// frame). In the old frame there is no host: the body fetches as it did (useAsync).
import { createContext, useContext } from 'react';

export type WinAnswer = { data: unknown; err: string | null; retry: () => void };
/** The answers by name: `full` (the FP 연속 차트's) · `series` · `segs` (the FP 차트's — 5단계 차례 1 걸음 7). */
export type WinData = { full?: WinAnswer; series?: WinAnswer; segs?: WinAnswer; concl?: WinAnswer }; // (concl: 롤 요약's one line — 5단계 차례 2)
export const WinDataContext = createContext<WinData | null>(null);
export const useWinData = (): WinData | null => useContext(WinDataContext);
