// rc5 #1 창과 탭 (S9a §2 · 검토 S7-63): this frame's windows — the tab row, the arranged ones — and the acts on them
// (open · the same analysis again · close with [되돌리기] · arrange). Replaces the 작업판 (core/ws/board — gone).
import { forgetScroll } from '../frame';
import { newId } from '../platform';
import { t } from '../terms';
import { allOf, arrange, arrangedOf, arrOf, closeOthers, closeWindows, front, frontOf, minsOf, openWindow, pickTab, shownTab, tabsOf, unarrange, type Arr } from '../ws/place';
import { K, type Change } from '../ws/model';
import { view, type Workspace } from '../ws/view';
import { GROUP } from './selection';
import type { World } from './world';

export function usePlaces(W: World) {
  const tabs = tabsOf(W.w, W.host), shown = shownTab(W.w, W.host), arranged = arrangedOf(W.w, W.host), arr = arrOf(W.w, W.host), mins = minsOf(W.w, W.host);
  /** An act that can be taken back once (S9a §2 — the four that lose something): the keys' values before it are written
   *  again by [되돌리기] on the said line (this frame's memory only — gone with the line). */
  const undoable = (changes: Change[], text: string) => {
    if (!changes.length) return;
    const before = changes.map((c) => { const e = W.ws.model.get(c.key); return e && !e.gone ? { key: c.key, value: e.value } : { key: c.key, gone: true as const }; });
    W.act(changes);
    W.setSay({ text, undo: () => { W.act(before); W.setSay(undefined); } });
  };
  return {
    tabs, shown, arranged, arr, mins,
    /** Open a window of a kind; `seed` — its first options (carried from the window it is opened from); `at` — the group's
     *  view values it opens on (S7-57b #6); `fresh` — a new window even when one of the kind is open (새 창으로 열기). */
    open: (kind: string, seed?: (w: Workspace, win: string) => Change[], at?: Record<string, unknown>, fresh?: boolean) => {
      const w = view(W.ws.model);
      const atC = Object.entries(at ?? {}).map(([key, value]) => ({ key: K.groupView(GROUP, key), value }));
      const was = fresh ? null : frontOf(w, { host: W.host, kind, focused: W.focused }); // (U-172 ②: the same analysis again — the open window comes forward)
      if (was) { W.act([...front(w, { host: W.host, win: was }), ...atC]); W.sync.focus(was); return; }
      const r = openWindow(w, { host: W.host, kind, group: GROUP, win: newId() });
      W.act([...r.changes, ...(seed?.(w, r.win) ?? []), ...atC]);
      W.sync.focus(r.win);
    },
    pick: (win: string) => { W.act(pickTab(view(W.ws.model), { host: W.host, win })); if (W.focused !== win) W.sync.focus(win); },
    close: (win: string) => {
      const w = view(W.ws.model), next = shownTab(w, W.host) === win ? null : W.focused;
      undoable(closeWindows(w, { host: W.host, wins: [win], keep: [GROUP] }), t('core.say.closed'));
      forgetScroll(win);
      const now = view(W.ws.model), s = shownTab(now, W.host);
      if (W.focused === win || !next) { const to = s ?? arrangedOf(now, W.host)[0] ?? null; if (to) W.sync.focus(to); } // (the window in use is always a drawn one — S9a §2)
    },
    closeOthers: (win: string) => {
      const w = view(W.ws.model), c = closeOthers(w, { host: W.host, win, keep: [GROUP] });
      undoable(c, t('core.say.closedN', { n: c.filter((x) => x.key.endsWith('.place') && x.gone).length }));
      if (W.focused !== win) W.sync.focus(win);
    },
    /** 보기 › 창 배열 — `none`: 모두 탭으로. `max`: the cells the main area has room for. */
    arrange: (how: Arr['how'] | 'none', max?: number) => {
      const w = view(W.ws.model);
      if (how === 'none') { const n = arrangedOf(w, W.host).length; undoable(unarrange(w, { host: W.host }), t('core.say.unarranged', { n })); return; }
      const r = arrange(w, { host: W.host, how, max, first: W.focused });
      const all = allOf(w, W.host).filter((id) => { const a = w.windows[id].place?.at; return a === 'tab' || a === 'float'; }).length;
      if (arrOf(w, W.host)?.how === how && arrangedOf(w, W.host).length === all) return; // (the same arrangement of them all — nothing to do)
      undoable(r.changes, r.left ? t('core.say.arrangeLeft', { n: all, a: all - r.left, b: r.left }) : t('core.say.arranged', { how: t(`core.cmd.arrange.${how}`), n: all }));
    },
  };
}
export type Places = ReturnType<typeof usePlaces>;
