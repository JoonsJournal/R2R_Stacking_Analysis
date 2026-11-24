// A window kind's options as commands (ARCH_05 6.9 ⑥ — "옵션은 저절로 명령이 됨" · stage 4 차례 4 걸음 9): a pick option
// gives one command per value (pressed when it is the value), a flag one toggle; they go where the option's `place`
// says — the ribbon's tab of that kind (`win.<kind>`), the quick menu, the window's tool row (step 11 — in the order
// its number says; a `toolsOne` pick is one button that shows the value and goes to the next). A number · a list · a
// range are set in the detail pane (no command). Off unless the window in use is of that kind (said why).
import type { CmdCtx, Command, Place } from '../commands/types';
import { t } from '../terms';
import type { OptionDef, WindowKind } from './kind';

/** The ribbon's tab of a window kind (shown while a window of that kind is in use — REQ-리본-3). */
export const kindTab = (kind: string): string => `win.${kind}`;

/** Off unless the window in use is of this kind. */
export const ofKind = (kind: string) => (c: CmdCtx) => (c.kind === kind ? null : 'core.cmd.noKindWindow');

/** The tool row's order of an option (true = after the numbered ones). */
const toolsAt = (o: OptionDef): number | undefined => (o.place?.tools === true ? 1000 : typeof o.place?.tools === 'number' ? o.place.tools : undefined);

function placeOf(kind: WindowKind, o: OptionDef, tools?: number): Place {
  return {
    ...(o.place?.ribbon ? { ribbon: { tab: kindTab(kind.id), group: o.term } } : {}),
    ...(o.place?.menu ? { menu: 'other' as const } : {}),
    ...(tools != null ? { tools } : {}),
    search: true,
  };
}

export function optionCommands(kind: WindowKind): Command[] {
  const out: Command[] = [];
  for (const o of kind.options ?? []) {
    const at = toolsAt(o);
    if (o.type === 'pick') {
      const vals = o.values ?? [];
      vals.forEach((v, i) => {
        out.push({ id: `opt.${kind.id}.${o.key}.${v.id}`, term: v.term, scope: 'window', icon: v.icon, place: placeOf(kind, o, at != null && !o.toolsOne ? at + i / 100 : undefined), needs: 'model',
          parent: { id: `opt.${kind.id}.${o.key}`, term: o.term }, // (S4-52: under its option's name in a menu)
          ...(v.short ? { label: () => t(v.short!) } : {}),
          when: ofKind(kind.id), on: (c) => c.opt?.(o.key) === v.id, run: (c) => c.setOpt?.(o.key, v.id) });
      });
      if (at != null && o.toolsOne && vals.length) {
        const cur = (c: CmdCtx) => vals.find((v) => v.id === c.opt?.(o.key)) ?? vals[0];
        out.push({ id: `opt.${kind.id}.${o.key}`, term: o.term, scope: 'window', place: { tools: at }, needs: 'model',
          label: (c) => t(cur(c).term), when: ofKind(kind.id),
          run: (c) => { const i = vals.indexOf(cur(c)); c.setOpt?.(o.key, vals[(i + 1) % vals.length].id); } });
      }
    } else if (o.type === 'flag') {
      out.push({ id: `opt.${kind.id}.${o.key}`, term: o.term, scope: 'window', place: placeOf(kind, o, at), needs: 'model',
        when: ofKind(kind.id), on: (c) => !!c.opt?.(o.key), run: (c) => c.setOpt?.(o.key, !c.opt?.(o.key)) });
    }
  }
  return out;
}
