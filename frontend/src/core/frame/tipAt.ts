// A tooltip for a place that is not an element — a window's drawing (step 8: `hit` → the lines of what is under the
// pointer). The frame's one TipHost takes it: shown after the same delay the first time, then it follows the pointer at
// once; null closes it.
import type { TipText } from './tipProps';

let toHost: ((t: TipText | null, x: number, y: number) => void) | null = null;
export function tipAt(t: TipText | null, x = 0, y = 0): void { toHost?.(t, x, y); }
/** TipHost only: who shows it (null when it goes). */
export function setTipHost(f: typeof toHost): void { toHost = f; }
