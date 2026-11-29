// A window's tool row (UI_04 R-6 · 걸음 2-6 — review S6-22 §3): the buttons shown and the rest under ⋯.
import { t } from '../terms';
import type { Button } from './parts';

/** A window's tool row (UI_04 R-6 · 걸음 2-6): ten at most — the rest in one ⋯ list, never dropped; a tool marked `fixed` keeps its
 *  place in the row (before the ⋯), the others give way. Their order stays. */
export const TOOLS_MAX = 10;
export function toolRow(tools: Button[]): Button[] {
  if (tools.length <= TOOLS_MAX) return tools;
  const room = Math.max(0, TOOLS_MAX - tools.filter((b) => b.fixed).length);
  let n = 0; const shown: Button[] = [], rest: Button[] = [];
  for (const b of tools) { if (b.fixed || n < room) { shown.push(b); if (!b.fixed) n++; } else rest.push(b); }
  return [...shown, { id: 'win.toolsMore', icon: 'more', term: 'core.cmd.toolsMore', label: '⋯', list: rest.flatMap((b) => b.list ?? [b]).map((x) => ({ ...x, label: x.label ?? t(x.term) })) }];
}
