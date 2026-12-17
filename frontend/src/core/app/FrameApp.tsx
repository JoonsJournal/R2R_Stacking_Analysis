// The frame of any process (review S4-4 · C-17): a process gives only its `AppDef` (core/app/def); the frame does the
// rest. Stage 4 — this file only ties the parts together (review S4-14): the world (storage · bus · memory —
// world.ts), what is chosen (selection.ts), the roots (roots.ts), the boards (boards.ts), the explorer (explorer.tsx),
// the detail pane (detail.tsx), the command list (commands.ts), the one place for keys (keys.ts), the windows
// (windows.tsx).
import type { CSSProperties, ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { openResults, ResultsContext, type Job } from '../results';
import { closeTop, Dialog, Icon, JobList, QuickMenu, Ribbon, SearchBox, StartPanel, StatusLine, TipHost, type FindGroup } from '../frame';
import { useJobs } from './jobs';
import { hasHandler, runHandler } from './handlers';
import { toolsOneOf } from '../windows/optionCommands';
import type { WinReport } from '../windows/kind';
import { MapTable } from '../frame/MapTable';
import { FRAME_MAP } from '../windows/map';
import { carryOptions, optionsOf, setOption } from '../windows/options';
import { view } from '../ws/view';
import { windowId } from './world';
import { defineCommands, offOf, ribbonOf, toolsOf, type CmdCtx } from '../commands';
import { copyText, newId } from '../platform';
import { allOf, arrangedOf, arrangeThese, cloneWindow, hasRoom, moveAllHost, moveHost, openSide, pinWindow, putHostAt, reorder, SEP_MAX, sepHit, sepHosts } from '../ws/place';
import { ancestorOf, resolve, splitBy, type TargetRef, type TargetSet } from '../targets';
import { keyOf } from '../targets/types';
import { t } from '../terms';
import { usePlaces } from './places';
import { leadOf, putLead, type Lead } from './lead';
import { firstOfKind, frameCommands, MENU_MAX, menuGroups, tabsOf } from './commands';
import type { AppDef } from './def';
import { DetailArea } from './detail';
import { useDetail } from './detailState';
import { ExplorerArea } from './explorer';
import { useExplorer } from './explorerState';
import { useKeys } from './keys';
import { useRoots } from './roots';
import { offForState, setOfWindow, useSelection } from './selection';
import { findGroups } from './search';
import { BoardArea } from './windows';
import { useLayouts } from './layouts';
import { useWsFile } from './wsfile';
import { useWorld } from './world';

export function FrameApp({ def }: { def: AppDef }) {
  const W = useWorld(def);
  const R = useRoots(def);
  const S = useSelection(def, W, R.list);
  const P = usePlaces(W, (k) => def.kinds.get(k)?.min);
  const openAt = useRef<Record<string, unknown> | null>(null); // (a body's open(kind, at) — the next open.<kind> opens on these view values)
  const E = useExplorer(def, W, S, R.roots, R.onChange);
  const D = useDetail(W, S);
  const keys = useKeys();
  const [presenting, setPresenting] = useState(false);
  // the start panel (UI_08 4장): open at first when the board has no window to carry on (Q9 — the last layouts come
  // with the workspace, stage 9); a window opening moves it aside (H-4)
  const windowsNow = Object.values(W.w.windows).filter((x) => x.place?.host === W.host).length;
  const [start, setStart] = useState(() => windowsNow === 0);
  useEffect(() => { if (windowsNow > 0) setStart(false); }, [windowsNow]);
  // structure test ②: this tab takes the window sent to it (`?take=`) when the model has it (the bus may bring it later)
  const take = useRef(typeof location !== 'undefined' ? new URLSearchParams(location.search).get('take') : null);
  // (별도 창 걸음 0 §2: a separate window knows the host it came from — its windows go back there when it closes · [본창으로])
  const from = useRef(typeof location !== 'undefined' ? new URLSearchParams(location.search).get('from') : null);
  const home = (id: string) => { if (from.current) W.act(moveHost(view(W.ws.model), { win: id, to: from.current })); };
  // (G9 §1 `sepTabs`: a separate window holds several windows as tabs — off: one window, as before)
  const sepTabs = !!(def.sepWin && def.g9?.sepTabs), thin = !!(from.current && def.sepWin);
  const hostNow = useRef(W.host); hostNow.current = W.host;
  // (G9 §2 `layouts`: 창 배치 저장 · 불러오기 — the main window's; off: not listed, as before)
  const LY = useLayouts({ def, W, on: !!def.g9?.layouts && !thin, show: (title, body) => setDialog({ title, body }), close: () => setDialog(null) });
  // (G9 §3 `wsFile`: 작업 공간 파일 — the main window's; off: the app's off buttons and the start panel's off line, as before)
  const WF = useWsFile({ def, W, LY, on: !!def.g9?.wsFile && !thin, show: (title, body) => setDialog({ title, body }), close: () => setDialog(null) });
  const [lmenu, setLmenu] = useState<{ x: number; y: number; opener: HTMLElement | null } | null>(null);
  useEffect(() => { if (!from.current) return; const bye = () => { const w0 = view(W.ws.model);
    for (const id of allOf(w0, W.host)) { try { localStorage.setItem(`anda.out.${w0.windows[id]?.kind}`, JSON.stringify({ x: screenX, y: screenY, w: outerWidth, h: outerHeight })); } catch { /* (no store) */ } }
    // (G9 §1: all its tabs to the end of the main row in their order — one act · its screen rect goes: no longer listed)
    if (sepTabs) { W.act(moveAllHost(w0, { from: hostNow.current, to: from.current! })); return; }
    W.act(allOf(w0, W.host).flatMap((id) => moveHost(view(W.ws.model), { win: id, to: from.current! }))); };
    window.addEventListener('beforeunload', bye); return () => window.removeEventListener('beforeunload', bye); }, []); // eslint-disable-line react-hooks/exhaustive-deps — (beforeunload: before the bus says bye at pagehide — world.ts)
  // (G9 §1 ②: a separate window writes its screen rect — moved · sized · looked at every 2 s, written only when it differs — the
  //  main window drops a tab inside it into this host instead of opening a new window)
  useEffect(() => { if (!thin || !sepTabs) return;
    const put = () => W.act(putHostAt(view(W.ws.model), { host: hostNow.current, at: { x: screenX, y: screenY, w: outerWidth, h: outerHeight } }));
    put(); const tick = setInterval(put, 2000); window.addEventListener('resize', put);
    return () => { clearInterval(tick); window.removeEventListener('resize', put); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const hadWin = useRef(false); // (a separate window left with none — its window went home: it closes itself)
  useEffect(() => { if (!from.current) return; if (windowsNow > 0) hadWin.current = true; else if (hadWin.current) window.close(); }, [windowsNow]);
  const sepOpen = (id: string, sx: number, sy: number, gx: number) => { // (§2-1 · 2-3 · 2-4: where it was let go · its last place · undo · blocked)
    const k = W.w.windows[id]?.kind ?? '', el = document.querySelector<HTMLElement>(`.core-win[data-win="${id}"]`)?.getBoundingClientRect();
    let last: { x: number; y: number; w: number; h: number } | null = null; try { last = JSON.parse(localStorage.getItem(`anda.out.${k}`) ?? 'null'); } catch { /* (none) */ }
    const sc = screen as Screen & { availLeft?: number; availTop?: number }; if (last && (last.x < (sc.availLeft ?? 0) - last.w / 2 || last.x > (sc.availLeft ?? 0) + sc.availWidth - 40 || last.y < (sc.availTop ?? 0) - 10 || last.y > (sc.availTop ?? 0) + sc.availHeight - 40)) last = { ...last, x: sx - gx, y: sy - 12 }; // (검토 S7-109 §2-4: off the screens now — the drop point)
    const w = last?.w ?? Math.min(Math.round(screen.availWidth * 0.7), Math.round(el?.width ?? 900)), h = last?.h ?? Math.min(Math.round(screen.availHeight * 0.7), Math.round(el?.height ?? 600));
    const u = new URL(location.href); u.searchParams.set('take', id); u.searchParams.set('from', from.current ?? W.host); // (G9 §1: from a separate window — the new one's home is the main window too)
    window.open(u.toString(), `anda-${id}`, `popup,noopener,left=${Math.round(last?.x ?? sx - gx)},top=${Math.round(last?.y ?? sy - 12)},width=${w},height=${h}`);
    const name = t(def.kinds.get(k)?.term ?? k);
    W.setSay({ text: t('core.say.sepOut', { name }), act: { term: 'core.say.sepBack', run: () => { W.setSay(undefined); W.act(moveHost(view(W.ws.model), { win: id, to: W.host })); } } });
    setTimeout(() => { if (view(W.ws.model).windows[id]?.place?.host === W.host) W.setSay({ text: t('core.say.sepBlocked'), act: { term: 'core.say.sepRetry', run: () => sepOpen(id, sx, sy, gx) } }); }, 2500); // (noopener: open says nothing — not taken in time: maybe blocked)
  };
  const nameOfWin = (id: string) => { const k = def.kinds.get(W.w.windows[id]?.kind ?? ''); return k ? t(k.term) : id; };
  const fullSay = (id: string) => W.setSay({ text: t('core.say.sepFull'), act: { term: 'core.say.sepRetry', run: () => { W.setSay(undefined); sepOpen(id, screenX + 80, screenY + 80, 0); } } });
  /** G9 §1 ① ②: a window into an open separate window (its host) — full: said, with a new separate window on the line. */
  const toSep = (id: string, host: string) => {
    const w0 = view(W.ws.model), was = w0.windows[id]?.place?.host;
    if (!w0.windows[id] || was === host) return;
    if (!hasRoom(w0, host)) { fullSay(id); return; }
    W.act(moveHost(w0, { win: id, to: host }));
    W.setSay({ text: t('core.say.sepOut', { name: nameOfWin(id) }), act: { term: 'core.say.sepBack', run: () => { W.setSay(undefined); if (was) W.act(moveHost(view(W.ws.model), { win: id, to: was })); } } });
  };
  /** A tab let go outside this browser window: inside an open separate window's screen rect — into it (G9 §1 ②) · else a new one. */
  const outAt = (id: string, sx: number, sy: number, gx: number) => { const h = sepTabs ? sepHit(view(W.ws.model), { me: W.host, sx, sy }) : null; if (h) toSep(id, h); else sepOpen(id, sx, sy, gx); };
  /** A separate window's head dropped here — a separate window takes it while it has room (G9 §1). */
  const winIn = (id: string) => { const w0 = view(W.ws.model); if (!w0.windows[id]) return; if (sepTabs && thin && w0.windows[id].place?.host !== W.host && !hasRoom(w0, W.host)) { W.setSay({ text: t('core.say.sepFull') }); return; } W.act(moveHost(w0, { win: id, to: W.host })); };
  useEffect(() => {
    const wins = (take.current ?? '').split(',').filter(Boolean); // (G9 §2: a layout's separate window takes its tabs, in order)
    const win = wins[0];
    if (!win || !W.w.windows[win]) return;
    take.current = null;
    for (const id of wins) if (W.w.windows[id]) W.act(moveHost(view(W.ws.model), { win: id, to: W.host }));
    W.sync.focus(win);
    const u = new URL(location.href); u.searchParams.delete('take'); history.replaceState(history.state, '', u.toString());
  });
  const [dialog, setDialog] = useState<{ title: string; body: ReactNode } | null>(null);
  const findRef = useRef<HTMLInputElement>(null);
  const folded = !!W.side.ribbon?.folded;
  const jobsOwn = useJobs(def, !!def.server); // (S4-32: the status line's count and list — S4-44: from the result store's poll when there is one)
  const [jobsPolled, setJobsPolled] = useState<Job[]>([]);
  const jobs = [...(def.server ? jobsPolled : jobsOwn), ...(def.jobs?.extra?.() ?? [])]; // (S4-25: the app's done rows too)
  // step 7 (ARCH_04 6.1): the frame's one result store — windows say their question, the store asks once and keeps it
  const results = useMemo(() => (def.server ? openResults({ server: def.server, waiter: windowId(def.id), after: (ms, fn) => { setTimeout(fn, ms); },
    onRestart: () => W.setSay({ text: t('core.results.restart') }), onDataChanged: () => W.setSay({ text: t('core.results.dataChanged') }),
    // (5단계 차례 0-가: the same list again keeps the same state — a new array every 2 s drew the whole frame and every
    //  window's body again, with nothing changed)
    // (F4: elapsedS · fraction move every poll — not a change of the list)
    onJobs: (l) => { const now = l.filter((j) => j.status === 'running' || j.status === 'queued'); const same = (a: Job[]) => JSON.stringify(a.map((x) => ({ ...x, elapsedS: undefined, fraction: undefined }))); setJobsPolled((was) => (same(was) === same(now) ? was : now)); } }) : null), [def]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!results) return;
    const tick = setInterval(() => { void results.tick(); }, 1000);
    const poll = setInterval(() => { if (!document.hidden) void results.poll(); }, 2000);
    const gone = () => { results.pageGone(); }; // (review S5-17: the page goes — its jobs let go after the server's grace)
    window.addEventListener('pagehide', gone);
    return () => { clearInterval(tick); clearInterval(poll); window.removeEventListener('pagehide', gone); };
  }, [results]);
  const [jobsOpen, setJobsOpen] = useState(false);
  // step 11 · S4-25: what each window's body says for its frame (the head's line · the notes) — the detail pane reads it too
  const [reports, setReports] = useState<Record<string, WinReport>>({});
  const [menu, setMenu] = useState<{ x: number; y: number; ref: TargetRef | null; opener: HTMLElement | null; win?: string; place?: string; refs?: TargetRef[]; head?: string; /** rc5 #1: a tab's menu — the window's own lines only */ tab?: true } | null>(null);
  const { source } = E.state;

  // (검토 S7-97a 동기화 · 대조표 X3 · X4 · X5: every path that changes the explorer's pick lets the lead go — as a tree click
  //  does (unlead) · a press in a window keeps it: it is set there)
  const unleadNow = () => { if (W.w.hosts[W.host]?.lead) W.act([putLead(W.host, null)]); };
  // (검토 S7-100d: 넘기기 hands a target from window to window (U-181) — the lead stays when it is inside what was passed
  //  (a passed node · a node under a passed one): the windows keep what the user was on · outside it, let go: they draw what was passed)
  const unleadOutside = (refs: TargetRef[]) => { const l = leadOf(W.w, W.host)?.ref; if (!l) return;
    if (!refs.some((r) => keyOf(r) === keyOf(l) || (r.kind !== l.kind && keyOf(ancestorOf(def.tree, l, r.kind) ?? l) === keyOf(r)))) unleadNow(); };
  const rootWas = useRef(S.root); // (X5: another data set picked — the lead (a ref of the one before) let go · not on the first draw)
  useEffect(() => { if (rootWas.current !== S.root) { rootWas.current = S.root; unleadNow(); } }, [S.root]); // eslint-disable-line react-hooks/exhaustive-deps
  const pickBelow = (ref: TargetRef) => { // UI_07 E-66: the shown children (open it first; children not read yet come when read)
    if (!source) return;
    const k = keyOf(ref);
    if (!E.state.openNodes.includes(k)) E.state.setOpen([...E.state.openNodes, k]);
    const go = () => { if (source.load(ref).state !== 'ready') return false; S.pickAll(source.children(ref)); unleadNow(); return true; };
    if (go()) return;
    const off = def.tree.subscribe(() => { if (go()) off(); });
  };
  const copyName = (ref: TargetRef) => { // E-68: said whether it worked (U-96 — the field's page may refuse the clipboard)
    const i = source?.info(ref);
    const what = i?.full ?? i?.label ?? ref.id;
    void copyText(what).then((r) => W.setSay({ text: r.ok ? t('core.menu.copied', { what }) : t('core.menu.copyFail') }));
  };
  const cmds = defineCommands(frameCommands({
    def,
    // (U-27: a window opened from the window in use takes the options its kind carries)
    open: (kind, from, fresh) => {
      const k = def.kinds.get(kind), fk = from ? W.w.windows[from]?.kind : undefined, fromKind = fk ? def.kinds.get(fk) : undefined;
      const at = openAt.current; openAt.current = null;
      P.open(kind, k && from && fromKind ? (w, win) => carryOptions(w, k, win, { win: from, kind: fromKind }) : undefined, at ?? undefined, fresh);
    },
    pick: S.pick, pickAll: (refs: TargetRef[]) => { S.pickAll(refs); unleadNow(); }, isMember: S.isMember, unpick: (...a: Parameters<typeof S.unpick>) => { S.unpick(...a); unleadNow(); }, pickBelow, copyName,
    winMenu: () => { // (Shift + F10: the window in use — at the middle of its body, of the current one; the focus comes back after)
      const id = W.focused, el = id ? document.querySelector<HTMLElement>(`.core-win[data-win="${id}"] .core-win-body`) : null, ref = S.set?.cur ?? S.members[0] ?? null;
      if (!id || !el || !ref) return;
      const b = el.getBoundingClientRect();
      setMenu({ x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2), ref, opener: document.activeElement as HTMLElement | null, win: id });
    },
    // F2 ⑤: what a kind refuses as mixed, split by its `same` · one window per part, arranged side by side (one act)
    split: (k, refs) => (k.takes.same?.length ? (splitBy(def.tree, refs, k.takes.same[0])?.map((p) => p.members) ?? null) : null),
    openSide: (k, parts) => {
      const at = Date.now(), by = windowId(def.id);
      const sets: TargetSet[] = parts.map((members) => ({ id: newId(), origin: { how: 'side' }, members, cur: null, span: null, fence: S.fence, kept: true, at, by })); // (대조표 X6: the parts take the pick's filter)
      const wins = parts.map(() => newId());
      const w0 = view(W.ws.model), before = arrangedOf(w0, W.host);
      // (S7-71 §1 ①: the rows the main area holds — a row's cells not under the windows' smallest bodies)
      const main = document.querySelector<HTMLElement>('main.core-main'), mins = [k, ...before.map((id) => def.kinds.get(w0.windows[id]?.kind ?? ''))].map((x) => x?.min);
      const mw = Math.max(240, ...mins.map((m) => m?.w ?? 0)), mh = Math.max(160, ...mins.map((m) => m?.h ?? 0));
      const rows = main && main.clientWidth / parts.length - 8 >= mw ? Math.max(1, Math.floor((main.clientHeight + 8) / (mh + 8))) : 1;
      const c = openSide(w0, { host: W.host, kind: k.id, group: newId(), sets, wins, rows,
        link: Object.fromEntries((k.ownWhenBound ?? []).map((x) => [x, false])) });
      const back = c.map((x) => { const e = W.ws.model.get(x.key); return e && !e.gone ? { key: x.key, value: e.value } : { key: x.key, gone: true as const }; });
      W.act(c);
      const toTabs = before.filter((id) => !arrangedOf(view(W.ws.model), W.host).includes(id)).length;
      W.sync.focus(wins[0]);
      W.setSay(toTabs ? { text: t('core.say.sideRowsFull', { n: toTabs }), undo: () => { W.act(back); W.setSay(undefined); } } : { text: t('core.say.sideBySide', { n: parts.length }) });
      return toTabs > 0;
    },
    // (차례 5: more than the kind takes is not off when it pages — the current one is drawn, the frame says "i / n")
    offFor: (refs, kind) => { if (!refs.length || !S.set) return null; const st = resolve({ ...S.set, members: refs, cur: refs[0] ?? null, span: null }, kind.takes, { set: 'follow', pick: 'all' }, def.tree, { fill: def.leadFill?.fill }).state; return st.k === 'over' && kind.takes.over === 'page' ? null : offForState(st, kind.words, (k) => { const x = def.tree.kind(k); return x ? t(x.term) : k; }); },
    isLeaf: (r) => !!source?.leaf(r), lookAt: D.lookAt,
    arr: P.arr?.how ?? null, arrange: (how) => P.arrange(how), stepWin: (d) => P.step(d),
    page: (d) => { // (UI_02 B-21: the window in use, if it pages — its units; at an end, said)
      const w = W.focused ? W.w.windows[W.focused] : undefined, k = w ? def.kinds.get(w.kind) : undefined;
      const ws = w ? setOfWindow(S.set, W.w.sets, w.binding) : null; // (F2 ①)
      const r = k && k.takes.over === 'page' && ws ? resolve(ws, k.takes, w!.binding, def.tree, { fill: def.leadFill?.fill }) : null;
      const to = r?.pages?.[(r.cur.index ?? 0) + d]; // (물음 ① · 밤 12/3: a paging press is a press in the window — a following window's
      // standing lead (another window's press) moves to the unit paged to, else it draws the lead again and the step is not seen)
      if (r?.pages && r.pages.length > 1 && !S.step(r.pages, r.cur.index ?? 0, d)) W.setSay({ text: t(d > 0 ? 'core.say.pageLast' : 'core.say.pageFirst') });
      else if (to && w!.binding?.set === 'follow' && leadOf(W.w, W.host)) W.act([putLead(W.host, { ref: to, win: W.focused! })]);
    },
    explorerShown: E.state.shown, toggleExplorer: E.state.toggleShown,
    detailOpen: D.open, toggleDetail: D.toggle, th: W.th, toTheme: W.toTheme,
    presenting, togglePresent: () => setPresenting((v) => !v),
    folded, toggleFold: () => W.putSide('ribbon', { folded: !folded }),
    startOpen: () => setStart(true), findFocus: () => findRef.current?.focus(),
    layouts: LY.on ? { menu: () => { const b = document.querySelector<HTMLElement>('[data-cmd="layout.menu"]')?.getBoundingClientRect();
      setLmenu({ x: Math.round(b?.left ?? 200), y: Math.round(b?.bottom ?? 120), opener: document.activeElement instanceof HTMLElement ? document.activeElement : null }); },
    save: LY.save, manage: LY.manage, none: LY.none(), noWin: LY.noWin() } : undefined,
    wsFile: WF.on ? { save: WF.save, open: WF.open } : undefined,
  }));
  // step 9: the window in use — its kind, its options, its body's handlers (the commands of the window read these)
  const fwin = W.focused ? W.w.windows[W.focused] : undefined;
  const fkind = fwin ? def.kinds.get(fwin.kind) : undefined;
  const SNow = useRef(S); SNow.current = S; // (the selection of this render — a command that finishes later reads and writes the latest)
  const ctx = (): CmdCtx => ({ win: W.focused ?? null, members: S.members, cur: S.set?.cur ?? null, root: S.root, fence: S.fence, setFence: (f) => SNow.current.setFence(f), say: (text) => W.setSay({ text }), show: (title, body) => setDialog({ title, body }), keys: () => cmds.all.filter((x) => x.place?.key).map((x) => ({ id: x.id, term: x.term, key: x.place!.key!, scope: x.scope })),
    kind: fkind?.id, opt: (key) => (fkind && W.focused ? optionsOf(W.w, fkind, W.focused)[key] : undefined),
    setOpt: (key, v) => { if (fkind && W.focused) W.act(setOption(view(W.ws.model), fkind, W.focused, key, v)); },
    view: (id) => runHandler(W.focused ?? null, id), can: (id) => hasHandler(W.focused ?? null, id), detail: (tab) => D.show(tab),
    // (걸음 2-3: a command that carries what is picked to another analysis)
    pickAll: (refs) => { SNow.current.pickAll(refs); unleadOutside(refs); }, picked: () => SNow.current.members, reveal: (ref) => { const k = keyOf(ref); if (!E.state.openNodes.includes(k)) E.state.setOpen(E.state.openNodes.concat(k)); }, open: (kind) => P.open(kind), kinds: () => Object.values(W.w.windows).filter((x) => x.place?.host === W.host).map((x) => x.kind) });
  // step 11: a window's own context (its tool row · its quick menu act on that window, not the one in use)
  const ctxOf = (id: string): CmdCtx => {
    const k = W.w.windows[id] ? def.kinds.get(W.w.windows[id].kind) : undefined;
    return { ...ctx(), win: id, kind: k?.id, opt: (key) => (k ? optionsOf(W.w, k, id)[key] : undefined),
      setOpt: (key, v) => { if (k) W.act(setOption(view(W.ws.model), k, id, key, v)); }, view: (cid) => runHandler(id, cid), can: (cid) => hasHandler(id, cid) };
  };
  // S4-55 (Excel's "…서식" place): a window's quick menu ends with 표시 옵션… — the detail pane's option tab — whenever its kind
  // places options there (the frame's rule: no window writes it)
  const winOptionsLine = (id?: string) => {
    const k = id && W.w.windows[id] ? def.kinds.get(W.w.windows[id].kind) : undefined;
    if (!id || !k || !(k.options ?? []).some((o) => o.place?.detail)) return [];
    return [[{ id: 'win.options', text: t('core.cmd.winOptions'), run: () => { if (W.focused !== id) W.sync.focus(id); D.show('option'); } }]];
  };
  // structure test ② (V070_PLAN2 4-3): a window to a new browser tab — the tab takes it (`?take=<window>`), the same window
  // in the same group (the bus carries the model)
  const winTabLine = (id?: string, sep = true) => (!id || !W.w.windows[id] ? [] : [[{ id: 'win.toBrowserTab', text: t('core.cmd.winToTab'), run: () => {
    // (noopener: a tab opened by script copies this tab's session store — its window id — and would be taken for a copy)
    const u = new URL(location.href); u.searchParams.set('take', id); window.open(u.toString(), '_blank', 'noopener');
  } }, ...(sep ? sepLines(id) : [])]]); // (G9 §1: '별도 창으로 ▸' on the tab · head menus — not in a body's menu, which keeps its twelve lines)
  // G9 §1 ①: '별도 창으로 ▸' — 새 별도 창 · each open separate window (its first tab's name + '외 n') · in a separate window [본창으로] too
  const sepLines = (id: string) => {
    if (!sepTabs) return [];
    const at = { x: screenX + (menu?.x ?? 80), y: screenY + (menu?.y ?? 80) };
    const sub = [{ id: 'win.sep.new', text: t('core.cmd.sepNew'), run: () => sepOpen(id, at.x, at.y, 0) },
      ...sepHosts(W.w, W.host).map((h) => ({ id: `win.sep.${h.host}`, text: h.n > 1 ? t('core.cmd.sepOf', { name: nameOfWin(h.first), n: h.n - 1 }) : nameOfWin(h.first),
        off: h.n >= SEP_MAX ? t('core.say.sepFull') : undefined, run: () => toSep(id, h.host) }))];
    return [{ id: 'win.toSep', text: t('core.cmd.winToSep'), run: () => {}, sub },
      ...(thin && from.current ? [{ id: 'win.home', text: t('core.cmd.winHome'), run: () => home(id) }] : [])];
  };
  // rc5 #1 (S9a §3-1): a window's own lines — 📌 · close · close the others · a copy · (arranged) the next cell
  const winPlaceLine = (id?: string) => {
    if (!id || !W.w.windows[id]) return [];
    const bound = W.w.sets[W.w.windows[id].binding?.set ?? ''], pinned = bound?.origin.how === 'pin', cur = SNow.current.set; // (걸음 3-4 📌)
    // (대조표 X7: a compare window pins its own part (not the explorer's pick) · unpinned it goes back to that part)
    const base = bound?.origin.how === 'side' ? bound : cur, back = pinned && bound?.origin.of && W.w.sets[bound.origin.of] ? bound.origin.of : null;
    const arr = P.arranged, i = arr.indexOf(id), others = allOf(W.w, W.host).length > 1, at = W.w.windows[id].place?.at;
    const rows = [
      ...(pinned || base ? [{ id: 'win.pin', text: t(pinned ? 'core.cmd.winUnpin' : 'core.cmd.winPin'), run: () => W.act(pinWindow(W.w, { win: id, set: pinned || !base ? null : { ...base, id: newId(), origin: { how: 'pin', ...(base === bound ? { of: bound.id } : {}) }, kept: true }, back })) }] : []),
      ...(arr.length > 1 && i >= 0 ? [{ id: 'win.swapNext', text: t('core.cmd.winSwapNext'), run: () => W.act(reorder(view(W.ws.model), { host: W.host, win: id, before: i + 2 < arr.length ? arr[i + 2] : i + 1 < arr.length ? null : arr[0] })) }] : []),
      ...(at === 'tab' || (at === 'float' && !W.w.windows[id].place?.arr) ? [{ id: 'win.min', text: t('core.cmd.winMin'), run: () => P.minimize(id) }] : []),
      ...(at === 'float' ? [{ id: 'win.tab', text: t('core.cmd.winTab'), run: () => P.toTab(id) }] : at === 'tab' ? [{ id: 'win.float', text: t('core.cmd.winFloat'), run: () => P.float(id) }] : []),
      { id: 'win.clone', text: t('core.cmd.winClone'), run: () => { const to = newId(); W.act(cloneWindow(view(W.ws.model), { host: W.host, win: id, to })); W.sync.focus(to); } },
      { id: 'win.closeIt', text: t('core.cmd.close'), run: () => P.close(id) },
      ...(others ? [{ id: 'win.closeOthers', text: t('core.cmd.winCloseOthers'), run: () => P.closeOthers(id) }] : []),
    ];
    // (G9 §1: a separate window's windows are tabs only — no floating · minimizing · arranging in it)
    return [thin && sepTabs ? rows.filter((x) => !['win.min', 'win.float', 'win.tab', 'win.swapNext'].includes(x.id)) : rows];
  };
  const winTools = (id: string) => {
    const k = W.w.windows[id] ? def.kinds.get(W.w.windows[id].kind) : undefined;
    if (!k) return [];
    const c = ctxOf(id);
    return toolsOf(cmds.all.filter((x) => x.id.startsWith(`opt.${k.id}.`) || (k.commands ?? []).some((y) => y.id === x.id)), c, (x) => { if (W.focused !== id) W.sync.focus(id); x.run(c); }, toolsOneOf(k));
  };
  // Esc, one step at a time (ARCH_05 6.7): ① what is on top (menu · panel) ③ ④ the span, the current one ⑦ the detail
  // pane when the focus is in it and nothing else is let go (D-8). The chosen set is never emptied by Esc (#29).
  const esc = () => {
    if (closeTop()) return;
    if (S.escapeStep()) return;
    if (D.open && document.activeElement?.closest('.core-detail')) { D.put({ open: false }); return; }
    if (presenting) setPresenting(false); // (⑦ — 발표 보기 is left last)
  };
  // rc5 #2 (S7-67 답 1): the frame's '지금 묶음' on the status line — no notice; a small [되돌리기] (the lead before) · ✕
  const leadNow = leadOf(W.w, W.host);
  const leadKey = leadNow ? `${keyOf(leadNow.ref)}|${leadNow.win}` : '';
  const leadPrev = useRef<{ key: string; was: Lead | null; now: Lead | null }>({ key: '', was: null, now: null });
  if (leadPrev.current.key !== leadKey) leadPrev.current = { key: leadKey, was: leadPrev.current.now, now: leadNow };
  const leadItems = leadNow ? [
    t('core.lead.now', { name: def.who?.(leadNow.ref) ?? source?.info(leadNow.ref).label ?? leadNow.ref.id }),
    ...(leadPrev.current.was ? [{ id: 'lead.back', text: t('core.lead.back'), run: () => W.act([putLead(W.host, leadPrev.current.was)]) }] : []),
    { id: 'lead.clear', text: '✕', run: () => W.act([putLead(W.host, null)]) },
  ] : [];
  keys.now.current = { cmds, ctx, esc, cur: () => S.set?.cur ?? null };
  const run = keys.run;
  const nameOf = (r: TargetRef) => def.who?.(r) ?? source?.info(r).label ?? r.id;
  const dflt = cmds.get('open.default')!;
  const find = (text: string): FindGroup[] => findGroups({ text, cmds, ctx: ctx(), def, S, run,
    pick: (ref, ctrl) => {
      S.pickAll([ref]); unleadNow();
      if (!E.state.shown) E.state.toggleShown(); // (the explorer shows it — Q-10)
      if (ctrl) setTimeout(() => run('open.default'), 0); // (Q-12: after the set is it)
    } });
  const firstKind = (c: CmdCtx) => firstOfKind(def, c).id; // (the same rule as Enter's — review S5-4 ①)
  const closeMenu = () => { const o = menu?.opener; setMenu(null); o?.focus(); };
  return (
    <ResultsContext.Provider value={results}>
    <div className={`core-root core-frame merged${E.state.shown ? '' : ' no-explorer'}${presenting ? ' present' : ''}${thin ? ' thin' : ''}${thin && sepTabs && windowsNow > 1 ? ' thin-tabs' : ''}`} /* (검토 S7-110 §2 · NOTE_1201d §5: a separate window is a thin frame — its window, head · tools · body · one status line) */ data-shell-frame={def.id}
      style={E.state.width ? ({ '--explorer-w': `${E.state.width}px` } as CSSProperties) : undefined}>
      <Ribbon tabs={ribbonOf(cmds, tabsOf(def, fkind?.id), ctx(), (id) => run(id))} folded={folded} onFold={(v) => W.putSide('ribbon', { folded: v })} head={{ app: t(def.title),
        center: <SearchBox find={find} inputRef={findRef} hint={t('core.search.hint')} onTab={(x) => { if (!E.state.shown) E.state.toggleShown(); E.view.setFilter(x); }} place={t(def.searchPlace ?? 'core.search.place')} />,
        right: (<>{def.titleChips?.({ root: S.root })}
        <button type="button" onClick={() => W.toTheme(W.th === 'dark' ? 'light' : 'dark')} data-cmd="theme">
          <Icon name={W.th === 'dark' ? 'moon' : 'sun'} size={16} /><span className="t-body">{t(W.th === 'dark' ? 'core.theme.dark' : 'core.theme.light')}</span>
        </button></>) }} />
      {E.state.shown && (
        <ExplorerArea def={def} S={S} roots={R.roots} E={E} unlead={() => { if (W.w.hosts[W.host]?.lead) W.act([putLead(W.host, null)]); }} lead={leadOf(W.w, W.host)?.ref ?? null}
          run={{ text: dflt.label?.(ctx()) ?? t(dflt.term), off: offOf(dflt, ctx()), go: () => run('open.default') }}
          onEnter={() => run('open.default')} onDouble={(r) => D.lookAt(r)} onMenu={(r, x, y, opener) => setMenu({ x, y, ref: r, opener })} />
      )}
      <BoardArea def={def} W={W} S={S} P={P} gateOf={(k) => def.gate?.(k, ctx()) ?? null} onOutAt={def.sepWin ? outAt : undefined} onHome={from.current ? home : undefined} onWinIn={def.sepWin ? winIn : undefined} tabsOnly={thin && sepTabs} tabsMore={LY.on ? LY.lines() : undefined} onTabMenu={(win, x, y) => setMenu({ x, y, ref: null, opener: document.activeElement instanceof HTMLElement ? document.activeElement : null, win, tab: true, head: (() => { const k = def.kinds.get(W.w.windows[win]?.kind ?? ''); return k ? t(k.term) : ''; })() })} detailWin={D.open ? D.followWin ?? null : null} offerOf={(o) => { const x = cmds.get(o.cmd); return x && !offOf(x, ctx()) ? { term: o.term, run: () => run(o.cmd) } : null; }} toolsOf={winTools} reports={reports} setReports={setReports} onHelp={(kid) => { const k = def.kinds.get(kid); if (k) setDialog({ title: t('core.help.of', { name: t(k.term) }), body: <MapTable frame={FRAME_MAP} kind={k.map ?? []} /> }); }} showPicked={() => D.show('picked')} goExplorer={() => E.state.filterRef.current?.focus()} onStart={() => setStart(true)} onMenu={(at, x, y, win) => { const opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null; // (걸음 2-6: a window's menu closed — the focus back where it was: the chart's keys go on)
        setMenu('kind' in at ? { x, y, ref: at, opener, win } : { x, y, ref: at.ref ?? null, opener, win, place: at.place, refs: at.refs, head: at.head }); }} onLook={(ref, tab) => D.lookAt(ref, tab)} onOpen={(k, at, from) => { openAt.current = at ?? null; const before = new Set(allOf(view(W.ws.model), W.host)); run(`open.${k}`); openAt.current = null;
          // (S7-71 §3 ①: a window a body opens is a tab — [나란히] puts the two side by side)
          const w2 = view(W.ws.model), to = allOf(w2, W.host).find((x) => !before.has(x) && w2.windows[x]?.kind === k) ?? allOf(w2, W.host).find((x) => w2.windows[x]?.kind === k && x !== from);
          if (from && to && to !== from && !(w2.windows[to]?.place?.arr && w2.windows[from]?.place?.arr)) { const kd = def.kinds.get(k);
            W.setSay({ text: t('core.say.openedTab', { name: kd ? t(kd.term) : k }), act: { term: 'core.say.sideTwo', run: () => { W.act(arrangeThese(view(W.ws.model), { host: W.host, wins: [from, to], how: 'side' })); W.sync.focus(to); } } }); } }} cover={<>
      {start && (
        <>
          <StartPanel close={() => setStart(false)} cards={(def.start ?? []).map((x) => { const c = cmds.get(x.cmd); return c ? { id: x.cmd, text: c.label?.(ctx()) ?? t(c.term), one: c.one ? t(c.one) : '', icon: x.icon, unit: x.unit,
            off: offOf(c, ctx()), badge: c.badge ? t(c.badge) : undefined, run: () => run(x.cmd) } : null; }).filter((x): x is NonNullable<typeof x> => !!x)}
            recent={(() => { const wsOpen = WF.on // (G9 §3: [작업 공간 열기] — a file picked · off: the line as before)
              ? <button type="button" className="core-link t-body" data-cmd="wsfile.open" data-tip={t('core.wsfile.openOne')} onClick={() => { setStart(false); WF.open(); }}>{t('core.start.openWs')}</button>
              : <button type="button" className="core-link t-body" aria-disabled="true" data-tip={t('core.start.openWs')} data-tip-off={t('core.start.openWsOff')}>{t('core.start.openWs')}</button>;
              return LY.on && LY.recent().length ? <><span className="t-label">{t('core.layout.recent')}</span>{LY.recent().map((x) => ( // (G9 §2: up to three, the most recent first)
                <button key={x.id} type="button" className="core-link t-body" data-layout={x.id} data-tip={t('core.layout.wins', { n: x.n })} onClick={() => { setStart(false); LY.load(x.id); }}>{x.name}</button>))}{WF.on ? wsOpen : null}</> : <><span className="t-body">{t('core.start.recentNone')}</span>{wsOpen}</>; })()} />
        </>
      )}
      {dialog && <Dialog title={dialog.title} close={() => setDialog(null)}>{dialog.body}</Dialog>}
      </>} />
      {D.open && <DetailArea def={def} W={W} S={S} D={D} source={source} nameOf={nameOf} winLine={D.followWin ? reports[D.followWin]?.line ?? null : null} />}
      {menu && <QuickMenu x={menu.x} y={menu.y} head={[menu.head ?? (menu.ref ? nameOf(menu.ref) : ''), def.menuHead?.({ ...(menu.win ? ctxOf(menu.win) : ctx()), hit: menu.ref ?? undefined, hits: menu.refs })].filter(Boolean).join(' · ')} groups={(() => { if (menu.tab) return [...winPlaceLine(menu.win), ...winTabLine(menu.win), ...winOptionsLine(menu.win)]; const frameLines = [...(!menu.place || menu.place === 'empty' ? [...winPlaceLine(menu.win), ...winTabLine(menu.win, false)] : []), ...winOptionsLine(menu.win)]; // (걸음 2-5 ②: the frame's window lines count toward the twelve)
          const nFrame = frameLines.reduce((n, g) => n + g.length, 0);
          const own = menuGroups(cmds, menu.win ? { ...ctxOf(menu.win), inWindow: true } : ctx(), menu.ref, run, menu.place, menu.refs, def.kinds, firstKind, def.tabs, nFrame);
          // (… and last, still over twelve: the frame's window lines one line '창' — U-129)
          const over = own.reduce((n, g) => n + g.length, 0) + nFrame > MENU_MAX && nFrame > 1;
          return [...own, ...(over ? [[{ id: 'win', text: t('core.menu.win'), run: () => {}, sub: frameLines.flat() }]] : frameLines)]; })()} close={closeMenu} />}
      {lmenu && <QuickMenu x={lmenu.x} y={lmenu.y} head={t('core.cmd.layouts')} groups={LY.lines()} close={() => { const o = lmenu.opener; setLmenu(null); o?.focus(); }} />}
      <StatusLine items={[t('core.status.ready'), ...leadItems, { id: 'status.jobs', text: t('core.status.jobs', { n: jobs.length }), run: () => setJobsOpen(true) },
        t(W.th === 'dark' ? 'core.theme.dark' : 'core.theme.light')]} />
      {jobsOpen && def.jobs && (
        <Dialog title={t('core.jobs.title')} close={() => setJobsOpen(false)} testid="jobs-dialog">
          <JobList jobs={jobs} name={def.jobs.name} actions={def.jobs.actions} stop={(id) => { void def.jobs!.stop(id).catch(() => {}); }} />
        </Dialog>
      )}
      <TipHost />
    </div>
    </ResultsContext.Provider>
  );
}

