// 검토 S7-98 §1 라 (U-189 동기화): the latest data stamp seen per data set — every answer of a data set carries it (X-Anda-Data,
// the server's middleware) and the jobs list too. What the app keeps beside the frame's store (the representative answer —
// rep.ts) compares its own stamp with this: another stamp = the data set was loaded again → asked again, the old one never shown.
const seen = new Map<string, string>();
export function noteStamp(root: string, stamp: string | null | undefined): void { if (root && stamp) seen.set(root, stamp); }
export const dataStampOf = (root: string): string | null => seen.get(root) ?? null;
/** For the tests. */
export const _forgetStamps = () => seen.clear();
