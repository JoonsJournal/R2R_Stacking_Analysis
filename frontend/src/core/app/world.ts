// The frame's world (review S4-14 — FrameApp split): this tab's window id, this browser's storage (start without
// waiting), the bus (other tabs follow), the frame's memory (`host.<id>.side`), focus, the said line, the theme.
import { useEffect, useReducer, useRef, useState } from 'react';
import { newId } from '../platform';
import { apply, theme, type Theme } from '../style/theme';
import { openChannel, openSync, type Sync } from '../sync';
import { t } from '../terms';
import { cloneFrame } from '../ws/place';
import { load } from '../ws/load';
import { K, openWs, value, type Change, type Ws } from '../ws/model';
import { view, type Workspace } from '../ws/view';
import type { AppDef } from './def';

const KEEP_TOMBS = 7 * 24 * 3600 * 1000;

/** This tab's window id — kept for the tab (a reload is the same window). A duplicated tab copies it; the bus finds
 *  that and the later page takes a new one (review S4-6). */
export function windowId(app: string, fresh?: string): string {
  const k = `anda.${app}.win`;
  try {
    if (fresh) { sessionStorage.setItem(k, fresh); return fresh; }
    const v = sessionStorage.getItem(k);
    if (v) return v;
    const id = newId();
    sessionStorage.setItem(k, id);
    return id;
  } catch { return fresh ?? newId(); }
}

type Started = { ws: Ws; sync: Sync; host: string; newer: boolean; unsaved: string[]; moved: { boards: number; wins: number } | null };
/** This page (one JS realm): its token and birth. Module level — a frame started twice in one page (React StrictMode's
 *  double mount in dev) is one page, not a duplicated tab: two tokens made the second start take a new id and copy the
 *  frame's windows (G9 check: a separate window drew a copy of the window it was sent). */
const PAGE = { token: newId(), born: Date.now() };


function start(def: AppDef, on: { model: () => void; focus: (id: string | null) => void; renamed: (id: string) => void; live: (key: string, body: unknown, t: 'live' | 'ptr') => void; readOnly: () => void }): Started {
  const me = windowId(def.id);
  const l = load(def.id, def.shape, def.ups ?? {}, { keepTombsMs: KEEP_TOMBS });
  const ws = openWs(me, l.store, l.model);
  if (l.newer) ws.writable = false;
  const sync = openSync({
    me, ws, channel: openChannel(def.id), newId,
    here: { build: def.build ?? { name: 'dev', made: 0, shape: def.shape }, frame: true, page: PAGE },
    on: { model: on.model, focus: on.focus, reload: on.model, readOnly: on.readOnly, renamed: on.renamed, signal: (t, key, body) => on.live(key, body, t) },
  });
  // (rc5 #1: the 작업판 of shape 1 became tabs — said once: how many of this frame's)
  const mv = typeof l.from === 'object' ? l.model.get(`meta.moved.h${me}`)?.value as { boards?: number; wins?: number } | undefined : undefined;
  return { ws, sync, host: `h${me}`, newer: l.newer, unsaved: l.unsaved, moved: mv && mv.boards ? { boards: Number(mv.boards), wins: Number(mv.wins ?? 0) } : null };
}

/** The frame's own memory, per frame (UI_07 Q3 — a tab's frame does not move another's). */
export type Side = {
  explorer?: { open?: Record<string, string[]>; filters?: Record<string, string>; sort?: string; width?: number; shown?: boolean };
  detail?: { open?: boolean; width?: number; tab?: 'target' | 'picked' | 'result' | 'option' };
  ribbon?: { folded?: boolean };
};

/** The said line: words · [되돌리기] · (S7-71 §3 ①) one more button of its own. */
export type Say = { text: string; undo?: () => void; act?: { term: string; run: () => void; tip?: string } };
export type World = {
  ws: Ws; sync: Sync; host: string; w: Workspace;
  act(changes: Change[]): void;
  focused: string | null;
  say: Say | undefined; setSay(s: Say | undefined): void;
  th: Theme; toTheme(n: Theme): void;
  side: Side;
  /** One part of the frame's memory changed (read fresh — the other parts are kept). */
  putSide<P extends keyof Side>(part: P, more: Side[P]): void;
  /** Values while they change (a wheel, a drag — review S4-36): shown at once in every window of this tab and sent to
   *  the other browser windows as a signal — never kept. The act that keeps the last one ends them (`act`). */
  live: { get(key: string): unknown; put(key: string, value: unknown, t?: 'live' | 'ptr'): void; sub(key: string, fn: () => void): () => void };
};

export function useWorld(def: AppDef): World {
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const [focused, setFocused] = useState<string | null>(null);
  const [say, setSay] = useState<Say | undefined>(undefined);
  const world = useRef<Started | null>(null);
  const lives = useRef(new Map<string, unknown>());
  const liveSubs = useRef(new Map<string, Set<() => void>>());
  // a pointer (`ptr` — many a second) is told only to who listens to its key, never by drawing the frame again (step 6)
  const told = (key: string, t: 'live' | 'ptr') => { for (const f of liveSubs.current.get(key) ?? []) f(); if (t === 'live') bump(); };
  if (!world.current) {
    world.current = start(def, {
      model: bump, focus: setFocused,
      // 차례 8: a newer build opened later — this window stops keeping; said when it happens (before: only at the start)
      readOnly: () => { setSay({ text: t('core.ws.readOnly') }); bump(); },
      live: (key, body, t) => { lives.current.set(key, body); told(key, t); },
      // a duplicated tab: a new id, a new frame — its boards copied with new windows (the copy and the first stay apart)
      renamed: (id) => {
        const w0 = world.current!;
        const host = `h${id}`;
        windowId(def.id, id);
        w0.sync.act(cloneFrame(view(w0.ws.model), { from: w0.host, to: host, newId }));
        w0.host = host;
        bump();
      },
    });
  }
  const { ws, sync, host } = world.current;
  const th: Theme = value<string>(ws.model, K.app('theme')) === 'light' ? 'light' : 'dark';
  // (S5-31: before the windows draw — a canvas reads the colours as it draws; set after the render, a theme change left
  //  every drawing in the old theme until something else drew it again. Idempotent: the same theme sets nothing new.)
  if (theme() !== th) apply(th);
  useEffect(() => { apply(th); }, [th]);
  useEffect(() => { // said once at the start (review S4-7 · UI_06 6장): keys not kept · a newer build open (read only)
    const w0 = world.current!;
    if (w0.unsaved.length) setSay({ text: t('core.ws.unsaved', { n: w0.unsaved.length }) });
    else if (w0.newer || !w0.ws.writable) setSay({ text: t('core.ws.readOnly') });
    else if (w0.moved) setSay({ text: t('core.say.boardsToTabs', { b: w0.moved.boards, n: w0.moved.wins }) });
  }, []);
  useEffect(() => { // the bus: here every 3 s · hidden · closing
    const tick = setInterval(() => sync.tick(), 3000);
    const vis = () => sync.hidden(document.hidden);
    const bye = () => sync.close();
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('pagehide', bye);
    return () => { clearInterval(tick); document.removeEventListener('visibilitychange', vis); window.removeEventListener('pagehide', bye); };
  }, [sync]);
  const act = (changes: Change[]) => { if (changes.length) { for (const c of changes) lives.current.delete(c.key); sync.act(changes); bump(); } };
  const sideNow = (): Side => (value<Record<string, unknown>>(ws.model, K.hostSide(host)) ?? {}) as Side;
  return {
    ws, sync, host, w: view(ws.model), act, focused, say, setSay, th,
    toTheme: (n) => act([{ key: K.app('theme'), value: n }]),
    side: sideNow(),
    putSide: (part, more) => { const s = sideNow(); act([{ key: K.hostSide(host), value: { ...s, [part]: { ...s[part], ...more } } }]); },
    live: {
      get: (key) => lives.current.get(key),
      put: (key, value, t = 'live') => { lives.current.set(key, value); sync.signal(t, key, value); told(key, t); },
      sub: (key, fn) => { const m = liveSubs.current; if (!m.has(key)) m.set(key, new Set()); m.get(key)!.add(fn); return () => { m.get(key)?.delete(fn); }; },
    },
  };
}
