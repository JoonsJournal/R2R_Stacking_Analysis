// The search's lines (review S4-14 — kept out of FrameApp; UI_08 3장 Q-4 ~ Q-12).
import { offOf, type CmdCtx, type Commands } from '../commands';
import type { FindGroup } from '../frame';
import type { TargetRef } from '../targets';
import { t } from '../terms';
import type { AppDef } from './def';
import type { Selection } from './selection';
/** The search's lines (UI_08 Q-4 ~ Q-12): the commands found by name, one-line meaning or id (later ones left out —
 *  off ones dimmed with the reason, Q-6), then the app's groups over its tree. */
export function findGroups(o: { text: string; cmds: Commands; ctx: CmdCtx; def: AppDef; S: Selection; run: (id: string) => void; pick: (ref: TargetRef, ctrl: boolean) => void }): FindGroup[] {
  const q = o.text.toLowerCase();
  const scored = o.cmds.all.filter((c) => c.place?.search && !c.later).map((c) => {
    const name = (c.label?.(o.ctx) ?? t(c.term)).toLowerCase();
    const one = c.one ? t(c.one).toLowerCase() : '';
    const s = name.includes(q) ? 0 : one.includes(q) ? 1 : c.id.toLowerCase().includes(q) ? 2 : -1;
    return { c, s };
  }).filter((x) => x.s >= 0).sort((a, b) => a.s - b.s);
  const cmds: FindGroup = { id: 'cmds', head: t('core.search.cmds'), icon: 'tool', total: scored.length,
    lines: scored.map(({ c }) => ({ id: `c-${c.id}`, text: c.label?.(o.ctx) ?? t(c.term), sub: c.one ? t(c.one) : undefined, off: offOf(c, o.ctx),
      badge: c.badge ? t(c.badge) : undefined, run: () => o.run(c.id) })) };
  const app = (o.def.search?.(o.text, { root: o.S.root, cur: o.S.set?.cur ?? o.S.members[0] ?? null }) ?? []).map((g): FindGroup => ({ id: g.id, head: g.head, icon: g.icon, total: g.total,
    lines: g.items.map((x, i) => ({ id: `${g.id}-${i}`, text: x.text, sub: x.sub, off: x.off, run: ({ ctrl }) => { if (x.ref) o.pick(x.ref, ctrl); } })) }));
  return [cmds, ...app];
}
