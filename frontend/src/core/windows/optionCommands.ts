// A window kind's options as commands (ARCH_05 6.9 ⑥ — "옵션은 저절로 명령이 됨" · stage 4 차례 4 걸음 9): a pick option
// gives one command per value (pressed when it is the value), a flag one toggle; they go where the option's `place`
// says — the ribbon's tab of that kind (`win.<kind>`), the quick menu. A number · a list · a range are set in the
// detail pane (no command). Off unless the window in use is of that kind (said why).
import type { CmdCtx, Command, Place } from '../commands/types';
import type { OptionDef, WindowKind } from './kind';

/** The ribbon's tab of a window kind (shown while a window of that kind is in use — REQ-리본-3). */
export const kindTab = (kind: string): string => `win.${kind}`;

/** Off unless the window in use is of this kind. */
export const ofKind = (kind: string) => (c: CmdCtx) => (c.kind === kind ? null : 'core.cmd.noKindWindow');

function placeOf(kind: WindowKind, o: OptionDef): Place {
  return {
    ...(o.place?.ribbon ? { ribbon: { tab: kindTab(kind.id), group: o.term } } : {}),
    ...(o.place?.menu ? { menu: 'other' as const } : {}),
    search: true,
  };
}

export function optionCommands(kind: WindowKind): Command[] {
  const out: Command[] = [];
  for (const o of kind.options ?? []) {
    if (o.type === 'pick') {
      for (const v of o.values ?? []) {
        out.push({ id: `opt.${kind.id}.${o.key}.${v.id}`, term: v.term, scope: 'window', place: placeOf(kind, o), needs: 'model',
          when: ofKind(kind.id), on: (c) => c.opt?.(o.key) === v.id, run: (c) => c.setOpt?.(o.key, v.id) });
      }
    } else if (o.type === 'flag') {
      out.push({ id: `opt.${kind.id}.${o.key}`, term: o.term, scope: 'window', place: placeOf(kind, o), needs: 'model',
        when: ofKind(kind.id), on: (c) => !!c.opt?.(o.key), run: (c) => c.setOpt?.(o.key, !c.opt?.(o.key)) });
    }
  }
  return out;
}
