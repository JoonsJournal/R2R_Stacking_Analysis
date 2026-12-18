// A window's options (ARCH_05 6.2 · ARCH_01 6.1 — stage 4 steps 0 ~ 3): where each lives by its `scope` — the window
// (`win.<id>.opt`), the kind (`kind.<kind>.opt.<key>` — a new window of the kind has it too), the sync group's view
// (`group.<id>.view.<key>` — the windows of that group), the app (`app.opt.<key>` — every window). Read in the order
// window → group → kind → the first value; written where its scope says. The body gets the values only — never where
// they are kept.
import { K, type Change } from '../ws/model';
import type { Workspace } from '../ws/view';
import type { Resolved } from '../targets';
import type { WindowKind } from './kind';

/** An option's first value: the app's settings' when it reads one (and it is there), else its `initial`. */
const firstOf = (o: WindowKind['options'][number]): unknown => { const v = o.firstFrom?.(); return v !== undefined ? v : o.initial; };

/** The values a window's body draws with. */
export function optionsOf(w: Workspace, kind: WindowKind, win: string): Record<string, unknown> {
  const x = w.windows[win];
  const out: Record<string, unknown> = {};
  for (const o of kind.options) {
    const own = o.scope === 'window' ? x?.opt?.[o.key] : undefined;
    const grp = o.scope === 'group' && x ? (x.link?.[o.key] === false ? x.own?.[o.key] : w.groups[x.group]?.view?.[o.key]) : undefined; // (F2 ③: a key the window keeps to itself)
    const knd = o.scope === 'kind' || o.scope === 'window' ? w.kinds[kind.id]?.[o.key] : undefined;
    const app = o.scope === 'app' ? w.appOpt[o.key] : undefined;
    out[o.key] = own !== undefined ? own : grp !== undefined ? grp : knd !== undefined ? knd : app !== undefined ? app : firstOf(o);
  }
  return out;
}

/** A new window's options from the window it is opened from (its kind's `carry` — U-27): the same key, a window option of
 *  the new kind that the other kind has too, a value the new kind allows. None: nothing carried. */
export function carryOptions(w: Workspace, kind: WindowKind, win: string, from: { win: string; kind: WindowKind } | null): Change[] {
  if (!from || !kind.carry?.length || !w.windows[from.win] || (kind.carryFrom && !kind.carryFrom.includes(from.kind.id))) return [];
  const had = optionsOf(w, from.kind, from.win);
  const opt: Record<string, unknown> = {};
  for (const key of kind.carry) {
    const o = kind.options.find((x) => x.key === key && x.scope === 'window');
    if (!o || !from.kind.options.some((x) => x.key === key)) continue;
    const v = had[key];
    if (v === undefined || (o.values && !o.values.some((x) => x.id === v))) continue;
    opt[key] = v;
  }
  return Object.keys(opt).length ? [{ key: K.winOpt(win), value: opt }] : [];
}

/** The change that sets one option, where its scope keeps it (an unknown key changes nothing). */
export function setOption(w: Workspace, kind: WindowKind, win: string, key: string, value: unknown): Change[] {
  const o = kind.options.find((x) => x.key === key);
  const x = w.windows[win];
  if (!o || !x) return [];
  if (o.scope === 'window') return [{ key: K.winOpt(win), value: { ...x.opt, [key]: value } }];
  if (o.scope === 'kind') return [{ key: K.kindOpt(kind.id, key), value }];
  if (o.scope === 'group') return [{ key: x.link?.[key] === false ? K.winOwn(win, key) : K.groupView(x.group, key), value }];
  return [{ key: K.appOpt(key), value }];
}

/** A value of the window's sync group's view that is not an option (UI_05 2.2 — the zoom: what part is looked at, the
 *  windows of the group together). */
export function viewOf(w: Workspace, win: string, key: string): unknown {
  const x = w.windows[win];
  if (x?.link?.[key] === false) return x.own?.[key]; // (F2 ②: kept to the window — not the group's)
  return x ? w.groups[x.group]?.view?.[key] : undefined;
}
/** The key a group view value lives at (the live value of a wheel or a drag goes by the same key — S4-36). */
export function viewKey(w: Workspace, win: string, key: string): string | null {
  const x = w.windows[win];
  if (x?.link?.[key] === false) return K.winOwn(win, key);
  return x ? K.groupView(x.group, key) : null;
}
/** Whether the kind's `keep` ties this view key (its `keepKeys` — none named: every one; no key: as the kind). */
export const tiedKey = (kind: WindowKind, key?: string): boolean => !!kind.keep && (key == null || !kind.keepKeys || kind.keepKeys.includes(key));
/** A view value as it is kept: with what it is for when the kind ties the key, else as it is. */
export const toKept = (kind: WindowKind, r: Resolved, key: string, v: unknown): unknown => (tiedKey(kind, key) ? { v, for: kind.keep!(r) } : v);
/** A kept view value as the window may use it (`keep` — step 12): the value if it was for this target (or the kind ties
 *  nothing), else nothing. */
export function forOf(kind: WindowKind, r: Resolved, kept: unknown, key?: string): unknown {
  if (!tiedKey(kind, key)) return kept;
  if (!kept || typeof kept !== 'object' || !('for' in kept)) return undefined; // (a value with no target: not this one's)
  const k = kept as { v: unknown; for: string };
  return k.for === kind.keep?.(r) ? k.v : undefined;
}
export function setView(w: Workspace, win: string, key: string, value: unknown): Change[] {
  const k = viewKey(w, win, key);
  return k ? [{ key: k, value }] : [];
}

/** The options a window lets go when it goes to another target (`onTarget: reset` — REQ-본-12). */
export function resetOnTarget(w: Workspace, kind: WindowKind, win: string): Change[] {
  return kind.options.filter((o) => o.onTarget === 'reset').flatMap((o) => setOption(w, kind, win, o.key, firstOf(o)));
}
