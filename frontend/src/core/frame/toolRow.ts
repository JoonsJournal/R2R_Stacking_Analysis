// A window's tool row (UI_04 R-6 · 걸음 2-6 — review S6-22 §3): the buttons shown and the rest under ⋯.
import { t } from '../terms';
import type { Button } from './parts';

/** A window's tool row (UI_04 R-6 · 걸음 2-6): ten places at most — the rest in one ⋯ list, never dropped; a tool marked `fixed`
 *  keeps its place in the row (before the ⋯), the others give way. Their order stays. The values of one choice side by side
 *  (`seg` — 전체 | 홀 | 짝: one press each, as before) take one place together and go together (review S7-10 §3). */
export const TOOLS_MAX = 10;
export function toolRow(tools: Button[]): Button[] {
  // (the places: a run of one `seg` is one)
  const places: Button[][] = [];
  for (const b of tools) { const last = places[places.length - 1]; if (b.seg && last && last[0].seg === b.seg) last.push(b); else places.push([b]); }
  if (places.length <= TOOLS_MAX) return tools;
  const room = Math.max(0, TOOLS_MAX - places.filter((g) => g[0].fixed).length);
  let n = 0; const shown: Button[] = [], rest: Button[] = [];
  for (const g of places) { const to = g[0].fixed || n < room ? shown : rest; for (const b of g) to.push(b); if (to === shown && !g[0].fixed) n++; }
  return [...shown, { id: 'win.toolsMore', icon: 'more', term: 'core.cmd.toolsMore', label: '⋯', list: rest.flatMap((b) => b.list ?? [b]).map((x) => ({ ...x, label: x.label ?? t(x.term) })) }];
}
