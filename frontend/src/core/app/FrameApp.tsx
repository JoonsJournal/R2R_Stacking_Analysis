// The frame of any process (review S4-4 · C-17): the tab's window id, this browser's storage (start without waiting),
// the bus (other tabs follow), boards, windows from the registered kinds, the explorer's handling of the registered
// tree, the frame's own commands and words. A process gives only its `AppDef` (core/app/def). Stage 4 step 2.
import { useEffect, useMemo, useReducer, useRef, useState, type CSSProperties } from 'react';
import { Board, BoardTabs, Chips, DetailPane, Explorer, ExplorerFoot, ExplorerTools, FilterPanel, Icon, Ribbon, SayLine, StatusLine, TipHost, TreePane, WidthGrip, WindowBox, type Chip, type WinState } from '../frame';
import { defineCommands, keyName, ribbonOf, type CmdCtx, type Command, type Commands } from '../commands';
import { newId } from '../platform';
import { apply, type Theme } from '../style/theme';
import { openChannel, openSync, type Sync } from '../sync';
import { act as targetAct, escape, pickAt, resolve, type Mods, type Resolved, type TargetRef, type TargetsModel } from '../targets';
import { keyOf } from '../targets/types';
import { t } from '../terms';
import { addBoard, boardsOf, cloneFrame, closeWindow, openWindow, pickBoard, setLayout, SHOWN, type Layout } from '../ws/board';
import { load } from '../ws/load';
import { K, openWs, value, type Change, type Ws } from '../ws/model';
import { targetChanges, targetsOf, view } from '../ws/view';
import type { AppDef, Root } from './def';

const GROUP = 'g1';
const KEEP_TOMBS = 7 * 24 * 3600 * 1000;

/** This tab's window id — kept for the tab (a reload is the same window). A duplicated tab copies it; the bus finds
 *  that and the later page takes a new one (review S4-6). */
function windowId(app: string, fresh?: string): string {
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

type World = { ws: Ws; sync: Sync; host: string; newer: boolean; unsaved: string[] };

function start(def: AppDef, on: { model: () => void; focus: (id: string | null) => void; renamed: (id: string) => void }): World {
  const me = windowId(def.id);
  const l = load(def.id, def.shape, {}, { keepTombsMs: KEEP_TOMBS });
  const ws = openWs(me, l.store, l.model);
  if (l.newer) ws.writable = false;
  const sync = openSync({
    me, ws, channel: openChannel(def.id), newId,
    here: { build: def.build ?? { name: 'dev', made: 0, shape: def.shape }, frame: true, page: { token: newId(), born: Date.now() } },
    on: { model: on.model, focus: on.focus, reload: on.model, readOnly: on.model, renamed: on.renamed },
  });
  return { ws, sync, host: `h${me}`, newer: l.newer, unsaved: l.unsaved };
}

/** The ribbon's tabs, in order (the frame's); their groups come from the command list. */
const TABS = [
  { id: 'tab.file', term: 'core.tab.file' }, { id: 'tab.home', term: 'core.tab.home' },
  { id: 'tab.view', term: 'core.tab.view' }, { id: 'tab.help', term: 'core.tab.help' },
];

export function FrameApp({ def }: { def: AppDef }) {
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const [focused, setFocused] = useState<string | null>(null);
  const [say, setSay] = useState<{ text: string } | undefined>(undefined);
  const world = useRef<World | null>(null);
  if (!world.current) {
    world.current = start(def, {
      model: bump, focus: setFocused,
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
  const { ws, sync } = world.current;
  const host = world.current.host;
  const w = view(ws.model);
  const [detail, setDetail] = useState(false);
  const th: Theme = value<string>(ws.model, K.app('theme')) === 'light' ? 'light' : 'dark';
  const [roots, setRoots] = useState<{ list: Root[] } | { err: string } | null>(null);
  const explorerFilter = useRef<HTMLInputElement | null>(null);
  const [filter, setFilter] = useState('');
  const { tree } = def;
  const [, treeTick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => tree.subscribe(treeTick), [tree]);

  useEffect(() => { apply(th); }, [th]);
  // the roots: read at the start, again when the tab is shown and every minute — a changed list is read again (UI_07 E-13)
  const rootsSeen = useRef<string | null>(null); // (null = not read yet — an empty list is a list, E-18)
  const readRoots = () => void def.roots().then((list) => {
    const sig = list.map((r) => `${r.id}:${r.n ?? ''}`).join('|');
    if (sig === rootsSeen.current) return;
    const first = rootsSeen.current === null;
    rootsSeen.current = sig;
    setRoots({ list });
    if (!first) treeAgain.current?.();
  }, (e: unknown) => setRoots({ err: e instanceof Error ? e.message : String(e) }));
  const treeAgain = useRef<(() => void) | null>(null);
  useEffect(() => {
    readRoots();
    const again = setInterval(readRoots, 60000);
    const vis = () => { if (!document.hidden) readRoots(); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(again); document.removeEventListener('visibilitychange', vis); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [def]);
  useEffect(() => { // said once at the start (review S4-7 · UI_06 6장): keys not kept · a newer build open (read only)
    const w0 = world.current!;
    if (w0.unsaved.length) setSay({ text: t('core.ws.unsaved', { n: w0.unsaved.length }) });
    else if (w0.newer || !w0.ws.writable) setSay({ text: t('core.ws.readOnly') });
  }, []);
  useEffect(() => { // the bus: here every 3 s · hidden · closing
    const tick = setInterval(() => sync.tick(), 3000);
    const vis = () => sync.hidden(document.hidden);
    const bye = () => sync.close();
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('pagehide', bye);
    return () => { clearInterval(tick); document.removeEventListener('visibilitychange', vis); window.removeEventListener('pagehide', bye); };
  }, [sync]);

  // the frame's one place for keys (ARCH_05 6.7): a text field keeps its keys · what a part already took is left ·
  // else the key map; Ctrl + A never selects the page's text (B-23)
  const cmdsRef = useRef<{ cmds: Commands; ctx: () => CmdCtx } | null>(null);
  const runCmd = (id: string) => {
    const r = cmdsRef.current;
    const c = r?.cmds.get(id);
    if (!r || !c || c.later || c.when?.(r.ctx())) return;
    c.run(r.ctx());
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.defaultPrevented || (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)))) return;
      const name = keyName(e);
      const c = cmdsRef.current?.cmds.forKey(name);
      if (c) { e.preventDefault(); runCmd(c.id); return; }
      if (name === 'Ctrl+A') e.preventDefault();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const act = (changes: Change[]) => { if (changes.length) { sync.act(changes); bump(); } };
  const boards = boardsOf(w, host);
  const board = boards.list.find((b) => b.id === boards.active) ?? boards.list[0];
  const layout: Layout = board.layout;

  const open = (kind: string) => {
    const r = openWindow(view(ws.model), { host, kind, group: GROUP, win: newId(), newBoard: newId() });
    act(r.changes);
    if (r.newBoard) setSay({ text: t('core.say.newBoard') });
    sync.focus(r.win);
  };
  const toLayout = (l: Layout) => {
    const r = setLayout(view(ws.model), { host, board: board.id, layout: l, newBoard: newId() });
    act(r.changes);
    if (r.moved.length) setSay({ text: t('core.say.movedBoard', { n: r.moved.length }) });
  };
  const toTheme = (n: Theme) => act([{ key: K.app('theme'), value: n }]);



  // the root in use: the model's (every tab the same), else the registered default, else the first
  const list = roots && 'list' in roots ? roots.list : [];
  const root = value<string>(ws.model, K.root()) ?? list.find((d) => d.isDefault)?.id ?? list[0]?.id ?? null;
  const rootName = list.find((d) => d.id === root)?.name ?? root ?? '';
  const tm: TargetsModel = targetsOf(w);
  const setId = tm.groups[GROUP]?.target;
  const set = setId ? tm.sets[setId] : undefined;
  const ctx = () => ({ at: Date.now(), by: ws.by, newId, tree });
  /** The group's set, made empty on the first act (a fresh workspace has none). */
  const withSet = (): TargetsModel => (set ? tm : (() => {
    const id = newId();
    return { sets: { ...tm.sets, [id]: { id, origin: { how: 'explorer' }, members: [], cur: null, span: null, fence: {}, kept: false, at: 0, by: '' } }, groups: { ...tm.groups, [GROUP]: { target: id, back: [] } } };
  })());
  const pick = (ref: TargetRef, mods: Mods) => {
    const before = withSet();
    const r = pickAt(before, GROUP, ref, mods, ctx());
    act(targetChanges(tm, r.model));
    if (r.said?.k === 'replaced') setSay({ text: t('core.say.replaced', { n: r.said.n }) });
  };
  const pickAll = (refs: TargetRef[]) => {
    const r = targetAct(withSet(), GROUP, { op: 'replace', refs }, ctx());
    act(targetChanges(tm, r.model));
    if (r.said?.k === 'replaced') setSay({ text: t('core.say.replaced', { n: r.said.n }) });
  };
  const escapeStep = () => { if (!set) return; const r = escape(tm, GROUP, ctx()); act(targetChanges(tm, r.model)); };
  /** The set made empty; what it held goes one step back (#29). */
  const emptied = (): { model: TargetsModel; n: number } => {
    const before = withSet();
    const sid = before.groups[GROUP].target;
    const n = before.sets[sid].members.length;
    return { n, model: { ...before, sets: { ...before.sets, [sid]: { ...before.sets[sid], members: [], cur: null, span: null } },
      groups: { ...before.groups, [GROUP]: { ...before.groups[GROUP], back: n ? [before.sets[sid], ...before.groups[GROUP].back].slice(0, 20) : before.groups[GROUP].back } } } };
  };
  const switchRoot = (to: string) => { // UI_07 Q8: the tree to that root · the set empties (said · one step back) · windows stay
    const { model, n } = emptied();
    act([{ key: K.root(), value: to }, ...targetChanges(tm, model)]);
    if (n) setSay({ text: t('core.say.switchedRoot', { n }) });
  };
  // the explorer's own: this frame's (UI_07 Q3 — a tab's tree does not move another's) — open nodes per root · filters
  // and sort (the text is not kept — E-22) · width · shown (E-23 · E-24)
  type Side = { explorer?: { open?: Record<string, string[]>; filters?: Record<string, string>; sort?: string; width?: number; shown?: boolean } };
  const side = (value<Record<string, unknown>>(ws.model, K.hostSide(host)) ?? {}) as Side;
  const ex = side.explorer ?? {};
  const putEx = (more: Side['explorer']) => act([{ key: K.hostSide(host), value: { ...side, explorer: { ...ex, ...more } } }]);
  const openNodes = root ? ex.open?.[root] ?? [keyOf(tree.rootRef(root))] : [];
  const setOpen = (keys: string[]) => { if (root) putEx({ open: { ...ex.open, [root]: keys } }); };
  const filters = ex.filters ?? {};
  const sorts = def.sorts ?? [];
  const sort = ex.sort ?? sorts[0]?.id ?? '';
  const shownEx = ex.shown !== false;
  const [panel, setPanel] = useState(false);
  const filtered = Object.values(filters).some(Boolean);
  const source = useMemo(() => root ? def.explorer({ root, rootName, roots: list, filter, filters, sort, go: switchRoot }) : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [def, root, rootName, list, filter, JSON.stringify(filters), sort, tree.version, set]);
  treeAgain.current = () => { if (source && root) source.reread(tree.rootRef(root)); };
  const unfilter = () => { setFilter(''); putEx({ filters: {}, sort: sorts[0]?.id }); };
  const chips: Chip[] = [
    ...(def.filters ?? []).filter((f) => filters[f.id]).map((f) => ({ id: f.id, text: `${t(f.term)} ${t(f.options.find((o) => o.id === filters[f.id])?.term ?? '')}`, clear: () => putEx({ filters: { ...filters, [f.id]: '' } }) })),
    ...(sorts.length > 1 && sort !== sorts[0].id ? [{ id: 'sort', text: t((() => { const x = sorts.find((y) => y.id === sort); return x?.chip ?? x?.term ?? ''; })()), clear: () => putEx({ sort: sorts[0].id }) }] : []),
  ];
  const summary = set && set.members.length ? def.summary?.(set.members) ?? { left: t('core.explorer.picked', { n: set.members.length }) } : { left: t('core.explorer.nothing') };
  const unpick = () => { // [✕ 선택 해제] (UI_07 E-79) — 2+: said, one step back (#29)
    const { model, n } = emptied();
    if (!n) return;
    act(targetChanges(tm, model));
    if (n > 1) setSay({ text: t('core.say.replaced', { n }) });
  };
  const explorerHead = roots === null ? <span className="t-label">{t('core.roots.loading')}</span>
    : 'err' in roots ? <span className="t-label">{t('core.roots.failed', { why: roots.err })}</span> : null;
  const resolvedOf = (takes: Parameters<typeof resolve>[1], binding: Parameters<typeof resolve>[2]): Resolved | null => (set ? resolve(set, takes, binding, tree) : null);
  /** The head's target: what the window draws, named by the app (S4-12); the root only when windows may see different
   *  roots (later — stage 9). */
  const targetOf = (r: Resolved | null): string => {
    const units = r?.units.map((u) => u.ref) ?? [];
    if (!units.length) return '';
    return def.targetName?.(units) ?? t('core.explorer.picked', { n: units.length });
  };
  const stateOf = (r: Resolved | null): WinState => {
    if (!r) return { k: 'ok' };
    const s = r.state;
    if (s.k === 'ok' || s.k === 'empty') return { k: 'ok' };
    if (s.k === 'loading') return { k: 'say', term: 'core.state.loading', tone: 'wait' };
    if (s.k === 'over') return { k: 'say', term: 'core.state.over', slots: { n: s.n, max: s.max }, tone: 'warn', action: { term: 'core.detail.picked', run: () => setDetail(true) } };
    if (s.k === 'few') return { k: 'say', term: 'core.state.few', slots: { min: s.min } };
    if (s.k === 'unfit') return { k: 'say', term: 'core.state.unfit', slots: { n: s.refs.length }, tone: 'info' };
    return { k: 'say', term: `core.state.${s.k}`, tone: 'warn' };
  };

  const shown = board.slots.slice(0, SHOWN[layout]);
  const anyWindow = shown.some(Boolean);
  const empty = !set || set.members.length === 0;
  // nothing chosen: the board says it once — in the window in use (else the first), never over a head (UI_06 Q1 · S4-8)
  const speaker = empty && anyWindow ? (shown.find((x) => x && x === focused) ?? shown.find(Boolean)) : null;
  const goExplorer = () => explorerFilter.current?.focus();

  // the command list (ARCH_05 6.4 · review S4-5): the ribbon, the keys (and later the menus and the search) read it;
  // a command is looked up when it runs (`cmdsRef` — never the function a button was drawn with)
  const H = { tab: 'tab.home', windows: 'core.group.windows', board: 'core.group.board' };
  const V = { tab: 'tab.view', group: 'core.group.view' };
  const cmds = defineCommands([
    ...def.kinds.list.map((k): Command => ({ id: `open.${k.id}`, term: k.term, one: k.one, icon: k.icon, scope: 'kind',
      when: () => k.off ?? null, run: () => open(k.id), place: { ribbon: { tab: H.tab, group: H.windows, big: true }, search: true } })),
    ...(def.commands ?? []),
    ...(['one', 'two', 'four'] as const).map((l): Command => ({ id: `layout.${l}`, term: `core.cmd.layout.${l}`, icon: { one: 'l1', two: 'llr', four: 'l22' }[l], scope: 'app',
      on: () => layout === l, run: () => toLayout(l), place: { ribbon: { tab: H.tab, group: H.board }, search: true } })),
    { id: 'board.add', term: 'core.board.add', icon: 'plus', scope: 'app', run: () => act(addBoard(view(ws.model), { host, board: newId() })), place: { ribbon: { tab: H.tab, group: H.board }, search: true } },
    { id: 'cmd.explorer', term: 'core.explorer.show', icon: 'sbl', scope: 'app', on: () => shownEx, run: () => putEx({ shown: !shownEx }), place: { ribbon: { tab: V.tab, group: V.group }, search: true } },
    { id: 'cmd.detail', term: 'core.cmd.detailToggle', icon: 'sbr', scope: 'app', on: () => detail, run: () => setDetail((v) => !v),
      place: { ribbon: { tab: V.tab, group: V.group }, key: 'Ctrl+.', search: true } }, // (the candidate key — UI_06 B-28)
    { id: 'cmd.theme', term: th === 'dark' ? 'core.theme.dark' : 'core.theme.light', icon: th === 'dark' ? 'moon' : 'sun', scope: 'app',
      run: () => toTheme(th === 'dark' ? 'light' : 'dark'), place: { ribbon: { tab: V.tab, group: V.group }, search: true } },
  ]);
  const cmdCtx = (): CmdCtx => ({ win: focused ?? null, members: set?.members ?? [] });
  cmdsRef.current = { cmds, ctx: cmdCtx };
  const tabs = ribbonOf(cmds, TABS, cmdCtx(), runCmd);
  return (
    <div className={`core-root core-frame merged${shownEx ? '' : ' no-explorer'}`} data-shell-frame={def.id}
      style={ex.width ? ({ '--explorer-w': `${ex.width}px` } as CSSProperties) : undefined}>
      <Ribbon tabs={tabs} head={{ app: t(def.title), right: (
        <button type="button" onClick={() => toTheme(th === 'dark' ? 'light' : 'dark')} data-cmd="theme">
          <Icon name={th === 'dark' ? 'moon' : 'sun'} size={16} /><span className="t-body">{t(th === 'dark' ? 'core.theme.dark' : 'core.theme.light')}</span>
        </button>) }} />
      {shownEx && <Explorer rows={[]} onRow={() => {}} onToggle={() => {}} head={explorerHead} filter={filter} onFilter={setFilter} filterRef={explorerFilter}
        tools={<ExplorerTools filtered={filtered} panel={panel} togglePanel={() => setPanel(!panel)} sortOn={sort !== (sorts[0]?.id ?? '')}
          sortText={t(sorts.find((x) => x.id === sort)?.term ?? 'core.explorer.sortNone')}
          toggleSort={() => { if (sorts.length > 1) putEx({ sort: sorts[(sorts.findIndex((x) => x.id === sort) + 1) % sorts.length].id }); }}
          collapse={() => { if (root) putEx({ open: { ...ex.open, [root]: [keyOf(tree.rootRef(root))] } }); }}
          close={() => putEx({ shown: false })} />}
        under={<>
          {panel && <FilterPanel close={() => setPanel(false)} groups={(def.filters ?? []).map((f) => ({ id: f.id, name: t(f.term), value: filters[f.id] ?? '',
            options: f.options.map((o) => ({ id: o.id, text: t(o.term) })), set: (v: string) => putEx({ filters: { ...filters, [f.id]: v } }) }))} />}
          <Chips chips={chips} />
        </>}
        foot={<ExplorerFoot left={summary.left} right={summary.right} clear={set?.members.length ? unpick : undefined} />}
        extra={<WidthGrip width={ex.width ?? (window.innerWidth < 1400 ? 220 : 260)} min={220} max={420} set={(w) => putEx({ width: w })} />}>
        {source && <TreePane source={source} open={openNodes} setOpen={setOpen} members={set?.members ?? []} cur={set?.cur ?? null} pick={pick} pickAll={pickAll}
          onEscape={escapeStep} onEnter={() => open(def.kinds.list[0].id)} onDouble={() => setDetail(true)} label={def.explorerLabel ? t(def.explorerLabel) : undefined}
          none={filter || filtered ? { text: t('core.explorer.none'), action: { text: t('core.explorer.unfilter'), run: unfilter } } : undefined} />}
        {!source && roots && 'list' in roots && !roots.list.length && def.emptyRoots && (
          <div className="core-row-none t-body" style={{ position: 'static' }} data-testid="explorer-empty">
            <span>{t(def.emptyRoots.term)}</span>
            {def.emptyRoots.actions.map((a) => <button key={a.term} type="button" className="core-link t-body" onClick={a.run}>{t(a.term)}</button>)}
          </div>
        )}
      </Explorer>}
      <div className="core-board-wrap" data-area="board">
        <BoardTabs tabs={boards.list.map((b, i) => ({ id: b.id, label: t('core.board.name', { n: i + 1 }) }))} active={board.id}
          onPick={(id) => act(pickBoard(view(ws.model), { host, board: id }))} onAdd={() => act(addBoard(view(ws.model), { host, board: newId() }))} />
        <Board layout={layout} over={<>
          <SayLine say={say} />
          {!anyWindow && (
            <div className="core-board-say" data-testid="board-say">
              <Icon name="s-info" size={20} /><span className="t-body">{t('core.board.noWindow')}</span>
            </div>
          )}
        </>}>
          {shown.map((id, i) => {
            const win = id ? w.windows[id] : undefined;
            const kind = win ? def.kinds.get(win.kind) : undefined;
            if (!id || !win || !kind) return <section key={`empty-${i}`} className="core-win core-win-empty" aria-hidden="true" />;
            const r = resolvedOf(kind.takes, win.binding);
            const state: WinState = empty
              ? id === speaker ? { k: 'say', term: 'core.board.empty', tone: 'info', action: { term: 'core.explorer.go', run: goExplorer } } : { k: 'say', term: kind.term, tone: 'info' }
              : stateOf(r);
            return (
              <WindowBox key={id} icon={kind.icon} name={t(kind.term)} active={focused === id} summary={targetOf(r)} count={r?.n.units ?? 0}
                onFocus={() => { if (focused !== id) sync.focus(id); }} onClose={() => act(closeWindow(view(ws.model), { host, win: id }))} moreOff={t('core.win.moreLater')}
                tools={[]} state={state}>
                {r && <kind.Body resolved={r} opt={win.opt} setOpt={(key, v) => act([{ key: K.winOpt(id), value: { ...win.opt, [key]: v } }])} win={id} />}
              </WindowBox>
            );
          })}
        </Board>
      </div>
      <DetailPane open={detail} line={t('core.state.empty')} rows={[]} />
      <StatusLine items={[t('core.status.ready'), t('core.status.jobs', { n: 0 }), t(th === 'dark' ? 'core.theme.dark' : 'core.theme.light')]} />
      <TipHost />
    </div>
  );
}
