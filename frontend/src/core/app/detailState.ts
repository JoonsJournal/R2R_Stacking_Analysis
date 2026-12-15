// The detail pane's memory and what it follows (review S4-14 — FrameApp split; UI_08 1장): open · width · tab per
// frame (D-1 · D-9 — Q1); the set and the window in use, or what a menu asked to see (until the set changes), or what
// was pinned (Q2 — a copy of the set and the window then).
import { useState } from 'react';
import type { DetailTab } from '../frame';
import type { TargetRef } from '../targets';
import type { Selection } from './selection';
import type { World } from './world';
import { seenOf } from '../ws/place';

export type DetailState = ReturnType<typeof useDetail>;

export function useDetail(W: World, S: Selection) {
  const dt = W.side.detail ?? {};
  const [look, setLook] = useState<{ ref: TargetRef; of: string } | null>(null);
  const [pin, setPin] = useState<{ members: TargetRef[]; win: string | null } | null>(null);
  const put = (more: NonNullable<typeof W.side.detail>) => W.putSide('detail', more);
  const follow = pin?.members ?? (look && look.of === S.membersKey ? [look.ref] : S.members);
  return {
    // (S7-73 §2 ①: none in use — e.g. after a reload, the focus is not kept — the one in sight)
    /** rc5 #5: what a double click asked to see (D-2) — the frame's rows for it come first, above a kind's own '대상'. */
    looking: !pin && !!look && look.of === S.membersKey,
    open: !!dt.open, dt, pin, setPin, follow, followWin: pin ? pin.win : W.focused && W.w.windows[W.focused] ? W.focused : seenOf(W.w, W.host), put,
    show: (tab?: DetailTab) => put({ open: true, ...(tab ? { tab } : {}) }),
    toggle: () => put({ open: !dt.open }),
    close: () => { put({ open: false }); setPin(null); },
    /** Open on this (a double click · the menu's 상세 보기 — D-2 · D-3); kept until the set changes. */
    lookAt: (ref: TargetRef | undefined, tab: DetailTab = 'target') => { setLook(ref ? { ref, of: S.membersKey } : null); put({ open: true, tab }); }, // (S8-9a Q-1: a tab asked)
  };
}
