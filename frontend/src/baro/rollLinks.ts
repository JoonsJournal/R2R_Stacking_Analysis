// 검토 S7-57b #6 · FEEDBACK_1201_롤 L2: a fragment of the roll conclusion pressed = the window that explains it, opened on
// its place. rc8's onLink only switched ④'s tab ('margin' · 'layers' · 'datum'); in a 2판 window each tab is a window kind,
// and the place is the sync group's view value it opens on (core `open(kind, at)`): a layer = the group's chosen layer
// (sel.layer — 층 히트맵 · FP 연속 차트 mark it).
import type { ConclusionFragment } from '../api';
import type { Selection } from '../lib/link';

const NO_SEL: Selection = { roll: null, uid: null, layer: null, span: null, from: '', at: 0, n: 0 };

type Link = NonNullable<ConclusionFragment['link']>;

/** rc8's ④ tab → the 2판 window kind (the conclusion rules L1 ~ L4 — backend/app/conclude.py). */
export const ROLL_LINK_KIND: Record<string, string> = { margin: 'rollmargin', layers: 'rollheat', datum: 'rolldatum', fprun: 'fprun', chain: 'rollchain' };

export function rollLinkOf(l: Link, sel: unknown, win: string): { kind: string; at?: Record<string, unknown> } | null {
  const kind = l.tab ? ROLL_LINK_KIND[l.tab] : undefined;
  if (!kind) return null;
  if (l.layer == null) return { kind };
  const was = (sel as Selection | undefined) ?? NO_SEL;
  return { kind, at: { sel: { ...was, layer: l.layer, span: null, from: win, at: Date.now(), n: (was.n ?? 0) + 1 } satisfies Selection } };
}
