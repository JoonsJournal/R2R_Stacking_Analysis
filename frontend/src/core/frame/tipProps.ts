// The tooltip's declarations (docs/v070/ui/UI_06 8장): what a part puts on an element, and how an off button stays
// reachable. Drawn by `TipHost` (Tip.tsx).

export const TIP_DELAY = 500;
/** A tooltip without a reason to read disappears after this; one with a reason (off) stays (UI_00 F-6). */
export const TIP_HIDE = 5000;

export type TipText = { name: string; key?: string; off?: string; one?: string; onlyCut?: boolean;
  /** One more line: where it opens (a command that goes to the old frame — review S4-21). */
  note?: string };

/** The data attributes a part puts on the element (texts already in the reader's language). */
export function tip(t: TipText): Record<string, string> {
  const a: Record<string, string> = { 'data-tip': t.name };
  if (t.key) a['data-tip-key'] = t.key;
  if (t.off) a['data-tip-off'] = t.off;
  if (t.one) a['data-tip-one'] = t.one;
  if (t.note) a['data-tip-note'] = t.note;
  if (t.onlyCut) a['data-tip-cut'] = '1';
  return a;
}

/** Off buttons stay in the focus order and reachable by the pointer so the reason can be read (UI_06 ② 자):
 *  `aria-disabled` instead of `disabled`, and the press is held back. */
export function offProps(off: boolean, run?: () => void) {
  return off
    ? { 'aria-disabled': true as const, onClick: (e: { preventDefault(): void }) => e.preventDefault() }
    : { onClick: run };
}
