// The command list (ARCH_05 6.4 · 6.6 — review S4-5): checked once (ids and keys unique — a key belongs to one
// command), the ribbon built from `place.ribbon`, a key event named the one way the list writes keys.
import type { Button, Tab } from '../frame/parts';
import { t } from '../terms';
import type { CmdCtx, Command, CommandDef, Off, RibbonPlace } from './types';

export type Commands = {
  readonly all: readonly Command[];
  get(id: string): Command | undefined;
  /** The command a key name belongs to (`Ctrl+.`). */
  forKey(name: string): Command | undefined;
};

/** An app's or a kind's commands as the frame runs them: a `needs: 'view'` command without `run` asks the window in use to
 *  do its own id (S4-60 (ㄴ) — the handler's name is the command's id, written once). Any other without `run`: an error. */
export function withRuns(list: CommandDef[]): Command[] {
  return list.map((c) => {
    if (c.run) return c as Command;
    if (c.needs !== 'view') throw new Error(`command without run: ${c.id}`);
    return { ...c, run: (x: CmdCtx) => { x.view?.(c.id); } };
  });
}

export function defineCommands(list: Command[]): Commands {
  const byId = new Map<string, Command>();
  const byKey = new Map<string, Command>();
  for (const c of list) {
    if (byId.has(c.id)) throw new Error(`command id twice: ${c.id}`);
    byId.set(c.id, c);
    const k = c.place?.key;
    if (k) {
      const n = normKey(k);
      const other = byKey.get(n);
      if (other) throw new Error(`key ${k} for both ${other.id} and ${c.id}`);
      byKey.set(n, c);
    }
  }
  return { all: list, get: (id) => byId.get(id), forKey: (name) => byKey.get(normKey(name)) };
}

/** `ctrl + .` · `Ctrl+.` · `Meta+.` → `Ctrl+.` (one spelling: Ctrl · Alt · Shift, then the key). */
export function normKey(k: string): string {
  const t = k.trim();
  const plus = t.endsWith('+') && (t.length === 1 || /\+\s*\+$/.test(t)); // the "+" key itself (`Ctrl++`)
  const parts = (plus ? t.replace(/\+\s*$/, '') : t).split('+').map((x) => x.trim()).filter(Boolean);
  const key = plus ? '+' : parts.pop() ?? '';
  const mods = new Set(parts.map((m) => (/^(ctrl|control|meta|cmd)$/i.test(m) ? 'Ctrl' : m[0].toUpperCase() + m.slice(1).toLowerCase())));
  return [...['Ctrl', 'Alt', 'Shift'].filter((m) => mods.has(m)), key.length === 1 ? key.toUpperCase() : key].join('+');
}

/** A key event's name in the list's spelling (⌘ is Ctrl — the field's Windows uses Ctrl). Letters and digits are
 *  named by the key pressed (`code` — Shift + 1 is "Shift+1", not "!") and keep Shift (review S4-13 — Ctrl+Shift+Z is
 *  not Ctrl+Z); named keys keep it too (Shift+F10); a symbol typed with Shift (`?` · `+`) is its own name, Shift dropped. */
export function keyName(e: { key: string; code?: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }): string {
  const m = /^(?:Key([A-Z])|Digit([0-9]))$/.exec(e.code ?? '');
  const key = m ? (m[1] ?? m[2]) : e.key === ' ' ? 'Space' : e.key; // (the space key has a name — a blank is trimmed away)
  const keepsShift = !!m || /^[a-z0-9]$/i.test(key) || key.length > 1;
  const mods = [e.ctrlKey || e.metaKey ? 'Ctrl' : '', e.altKey ? 'Alt' : '', e.shiftKey && keepsShift ? 'Shift' : ''].filter(Boolean);
  return normKey([...mods, key].join('+'));
}

/** As shown in a tooltip: `Ctrl + .`. */
export const keyLabel = (k: string) => { const n = normKey(k); return n.endsWith('++') ? `${n.slice(0, -2).split('+').join(' + ')} + +` : n.split('+').join(' + '); };

/** The words of a reason. */
export const offWords = (o: Off): string => (typeof o === 'string' ? t(o) : t(o.term, o.slots));

/** Why a command is off now, in words — `later` (U-46) first; undefined when it can run. */
export function offOf(x: Command, c: CmdCtx): string | undefined {
  if (x.later) return t(x.later);
  const w = x.when?.(c);
  return w ? offWords(w) : undefined;
}

/** The ribbon from the list: the tabs in the frame's order, each tab's groups in the order first registered. The
 *  buttons run by id — the command is looked up when pressed (`run`). */
export function ribbonOf(cmds: Commands, tabs: { id: string; term: string; unit?: string; soon?: string; groups?: string[]; context?: boolean }[], c: CmdCtx, run: (id: string) => void): Tab[] {
  return tabs.map((tab) => {
    const groups: { term: string; buttons: Button[] }[] = [];
    for (const x of cmds.all) {
      const places = x.place?.ribbon ? ([] as RibbonPlace[]).concat(x.place.ribbon) : [];
      for (const r of places.filter((p) => p.tab === tab.id)) {
        let g = groups.find((y) => y.term === r.group);
        if (!g) { g = { term: r.group, buttons: [] }; groups.push(g); }
        g.buttons.push({ id: x.id, icon: x.icon ?? 'tool', term: x.term, big: r.big, one: x.one, on: x.on?.(c),
          offText: offOf(x, c), key: x.place?.key ? keyLabel(x.place.key) : undefined, badge: x.badge ? t(x.badge) : undefined, run: () => run(x.id) });
      }
    }
    // a tab may fix its groups' order (else the order first registered — the frame's commands come first)
    if (tab.groups) { const at = (g: string) => { const i = tab.groups!.indexOf(g); return i < 0 ? tab.groups!.length : i; }; groups.sort((a, b) => at(a.term) - at(b.term)); }
    return { id: tab.id, term: tab.term, groups, ...(tab.unit ? { unit: tab.unit } : {}), ...(tab.soon ? { soon: t(tab.soon) } : {}), ...(tab.context ? { context: true } : {}) };
  });
}

/** A window's tool row (step 11 — ARCH_05 6.5 · UI_05 3장): the commands placed on it, in their order, with that window
 *  as the context. A button without an icon is a word button (its label). Off ones are drawn off with their reason. */
export function toolsOf(list: Command[], c: CmdCtx, run: (x: Command) => void, one: Set<string> = new Set()): Button[] {
  const out: Button[] = [];
  for (const x of list.filter((y) => y.place?.tools != null).sort((a, b) => a.place!.tools! - b.place!.tools!)) {
    const off = offOf(x, c);
    const b: Button = { id: x.id, icon: x.icon ?? 'tool', term: x.term, one: x.one, on: x.on?.(c), offText: off, label: x.label?.(c) ?? (x.icon ? undefined : t(x.term)), words: !x.icon,
      key: x.place?.key ? keyLabel(x.place.key) : undefined, run: () => { if (!offOf(x, c)) run(x); }, ...(x.place?.toolsFixed ? { fixed: true } : {}), ...(x.parent && !one.has(x.parent.id) ? { seg: x.parent.id } : {}) };
    // review S4-51: a thing shown as one button — the value in use + ▾, its values in a list under it
    if (x.parent && one.has(x.parent.id)) {
      let head = out.find((y) => y.id === x.parent!.id);
      if (!head) { head = { id: x.parent.id, icon: 'tool', term: x.parent.term, words: true, list: [], offText: off }; out.push(head); }
      head.list!.push(b);
      if (b.on) head.label = b.label;
      continue;
    }
    out.push(b);
  }
  for (const h of out) if (h.list && !h.label) h.label = h.list[0]?.label;
  return out;
}
