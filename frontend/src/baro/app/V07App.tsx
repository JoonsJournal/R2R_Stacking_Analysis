// The new frame (2판) of this app — stage 4 step 2 ①: the frame's skeleton, the board and the window registry on the
// real workspace model (core/ws — this browser's storage, start without waiting) and the bus (core/sync — other tabs
// follow). Opened only as the third frame value `?shell=v07` until G4 (ARCH_07 6.1-가). The explorer's tree (step 2 ②)
// and the detail pane · ribbon · search (③) come next; until then they say so, never stand empty.
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Board, BoardTabs, DetailPane, Explorer, Icon, Ribbon, SayLine, StatusLine, TipHost, TreePane, WindowBox, type Button, type Tab, type WinState } from '../../core/frame';
import { escape, pickAt, resolve, type Mods, type Resolved, type TargetRef, type TargetsModel } from '../../core/targets';
import { newId } from '../../core/platform';
import { apply, type Theme } from '../../core/style/theme';
import { openChannel, openSync, type Sync } from '../../core/sync';
import { t } from '../../core/terms';
import { addBoard, boardsOf, closeWindow, openWindow, pickBoard, setLayout, SHOWN, type Layout } from '../../core/ws/board';
import { load } from '../../core/ws/load';
import { K, openWs, value, type Change, type Ws } from '../../core/ws/model';
import { targetChanges, targetsOf, view } from '../../core/ws/view';
import { baroSource } from '../explorer';
import { BaroTree } from '../tree';
import { KINDS } from '../kinds';
import { readDatasets, type Dataset } from '../server';

const APP = 'baro';
const SHAPE = 1;
const GROUP = 'g1';
const KEEP_TOMBS = 7 * 24 * 3600 * 1000;

/** This browser window's id: kept for the tab (a reload is the same window and finds its boards again). */
function windowId(): string {
  try {
    const k = 'anda.baro.win';
    const v = sessionStorage.getItem(k);
    if (v) return v;
    const id = newId();
    sessionStorage.setItem(k, id);
    return id;
  } catch { return newId(); }
}

type World = { ws: Ws; sync: Sync; me: string; host: string; newer: boolean; unsaved: string[] };

function start(onModel: () => void, onFocus: (id: string | null) => void): World {
  const me = windowId();
  const host = `h${me}`;
  const l = load(APP, SHAPE, {}, { keepTombsMs: KEEP_TOMBS });
  const ws = openWs(me, l.store, l.model);
  if (l.newer) ws.writable = false;
  const sync = openSync({
    me, ws, channel: openChannel(APP),
    here: { build: { name: String(import.meta.env.VITE_BUILD_NAME ?? 'dev'), made: Number(import.meta.env.VITE_BUILD_MADE ?? 0), shape: SHAPE }, frame: true },
    on: { model: onModel, focus: onFocus, reload: onModel, readOnly: onModel },
  });
  return { ws, sync, me, host, newer: l.newer, unsaved: l.unsaved };
}

export function V07App() {
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const [focused, setFocused] = useState<string | null>(null);
  const world = useRef<World | null>(null);
  if (!world.current) world.current = start(bump, setFocused);
  const { ws, sync, host } = world.current;
  const w = view(ws.model);
  const [say, setSay] = useState<{ text: string } | undefined>(undefined);
  const [detail, setDetail] = useState(false);
  // the theme is the app's (one for every tab of this browser — it follows the model, so another tab's switch shows here)
  const th: Theme = value<string>(ws.model, K.app('theme')) === 'light' ? 'light' : 'dark';
  const [sets, setSets] = useState<{ list: Dataset[] } | { err: string } | null>(null);
  const explorerFilter = useRef<HTMLInputElement | null>(null);
  const [filter, setFilter] = useState('');
  const tree = useMemo(() => new BaroTree(), []);
  const [, treeTick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => tree.subscribe(treeTick), [tree]);

  useEffect(() => { apply(th); }, [th]);
  useEffect(() => { void readDatasets().then((list) => setSets({ list }), (e: unknown) => setSets({ err: e instanceof Error ? e.message : String(e) })); }, []);
  useEffect(() => { // the bus: here every 3 s · hidden · closing
    const tick = setInterval(() => sync.tick(), 3000);
    const vis = () => sync.hidden(document.hidden);
    const bye = () => sync.close();
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('pagehide', bye);
    return () => { clearInterval(tick); document.removeEventListener('visibilitychange', vis); window.removeEventListener('pagehide', bye); };
  }, [sync]);

  const act = (changes: Change[]) => { if (changes.length) { sync.act(changes); bump(); } };
  const boards = boardsOf(w, host);
  const board = boards.list.find((b) => b.id === boards.active) ?? boards.list[0];
  const layout: Layout = board.layout;

  const open = (kind: string) => {
    const r = openWindow(view(ws.model), { host, kind, group: GROUP, win: newId(), newBoard: newId() });
    act(r.changes);
    if (r.newBoard) setSay({ text: t('core.say.newBoard') });
    sync.focus(r.win); // the window just opened is the one in use
  };
  const toLayout = (l: Layout) => {
    const r = setLayout(view(ws.model), { host, board: board.id, layout: l, newBoard: newId() });
    act(r.changes);
    if (r.moved.length) setSay({ text: t('core.say.movedBoard', { n: r.moved.length }) });
  };
  const toTheme = (n: Theme) => act([{ key: K.app('theme'), value: n }]);

  const tabs: Tab[] = useMemo(() => [
    { id: 'tab.file', term: 'core.tab.file', groups: [] },
    { id: 'tab.home', term: 'core.tab.home', groups: [
      { term: 'baro.group.windows', buttons: KINDS.list.map((k): Button => ({ id: `open.${k.id}`, icon: k.icon, term: k.term, big: true, run: () => open(k.id) })) },
      { term: 'baro.group.board', buttons: [
        ...(['one', 'two', 'four'] as const).map((l): Button => ({ id: `layout.${l}`, icon: { one: 'l1', two: 'llr', four: 'l22' }[l], term: `baro.cmd.layout.${l}`, on: layout === l, run: () => toLayout(l) })),
        { id: 'board.add', icon: 'plus', term: 'core.board.add', run: () => act(addBoard(view(ws.model), { host, board: newId() })) },
      ] },
    ] },
    { id: 'tab.view', term: 'core.tab.view', groups: [
      { term: 'baro.group.view', buttons: [
        { id: 'cmd.detail', icon: 'sbr', term: 'core.cmd.detailToggle', key: 'Ctrl + .', on: detail, run: () => setDetail((v) => !v) },
        { id: 'cmd.theme', icon: th === 'dark' ? 'moon' : 'sun', term: th === 'dark' ? 'core.theme.dark' : 'core.theme.light', run: () => toTheme(th === 'dark' ? 'light' : 'dark') },
      ] },
    ] },
    { id: 'tab.help', term: 'core.tab.help', groups: [] },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [layout, detail, th, board.id]);

  useEffect(() => { // Ctrl + . — the detail pane (the candidate key — UI_06 B-28)
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === '.') { e.preventDefault(); setDetail((v) => !v); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  // the data set in use: the model's (every tab the same), else the server's default, else the first
  const list = sets && 'list' in sets ? sets.list : [];
  const root = value<string>(ws.model, K.root()) ?? list.find((d) => d.default)?.id ?? list[0]?.id ?? null;
  const rootName = list.find((d) => d.id === root)?.name ?? root ?? '';
  // what the group looks at (one sync group in step 2)
  const tm: TargetsModel = targetsOf(w);
  const setId = tm.groups[GROUP]?.target;
  const set = setId ? tm.sets[setId] : undefined;
  const ctx = () => ({ at: Date.now(), by: world.current!.me, newId, tree });
  /** The group's set, made empty on the first act (a fresh workspace has none). */
  const withSet = (): TargetsModel => (set ? tm : (() => {
    const id = newId();
    return { sets: { ...tm.sets, [id]: { id, origin: { how: 'explorer' }, members: [], cur: null, span: null, fence: {}, kept: false, at: 0, by: '' } }, groups: { ...tm.groups, [GROUP]: { target: id, back: [] } } };
  })());
  const said = (k?: { k: string; n?: number }) => { if (k?.k === 'replaced') setSay({ text: t('core.say.replaced', { n: k.n ?? 0 }) }); };
  const pick = (ref: TargetRef, mods: Mods) => {
    const before = withSet();
    const r = pickAt(before, GROUP, ref, mods, ctx());
    act(targetChanges(tm, r.model));
    said(r.said as { k: string; n?: number } | undefined);
  };
  const escapeStep = () => { if (!set) return; const r = escape(tm, GROUP, ctx()); act(targetChanges(tm, r.model)); };
  const switchRoot = (to: string) => { // UI_07 Q8: the tree to that root · the set empties (2+: one line + [되돌리기]) · windows stay
    const before = withSet();
    const n = before.sets[before.groups[GROUP].target].members.length;
    const cleared = { ...before, sets: { ...before.sets, [before.groups[GROUP].target]: { ...before.sets[before.groups[GROUP].target], members: [], cur: null, span: null } },
      groups: { ...before.groups, [GROUP]: { ...before.groups[GROUP], back: n ? [before.sets[before.groups[GROUP].target], ...before.groups[GROUP].back].slice(0, 20) : before.groups[GROUP].back } } };
    act([{ key: K.root(), value: to }, ...targetChanges(tm, cleared)]);
    if (n) setSay({ text: t('baro.say.switched', { n }) });
  };
  // open nodes: this frame's, per root (UI_07 Q3 · REVIEW_S4_1 Q3 — a tab's tree does not move another's)
  const side = (value<Record<string, unknown>>(ws.model, K.hostSide(host)) ?? {}) as { explorer?: { open?: Record<string, string[]> } };
  const openNodes = root ? side.explorer?.open?.[root] ?? [`${root}/dataset:${root}`] : [];
  const setOpen = (keys: string[]) => { if (!root) return; act([{ key: K.hostSide(host), value: { ...side, explorer: { ...side.explorer, open: { ...side.explorer?.open, [root]: keys } } } }]); };
  const source = useMemo(() => root ? baroSource({ tree, root, rootName, others: list.map((d) => ({ id: d.id, name: d.name, n: d.n_bars })), filter, go: switchRoot }) : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tree, root, rootName, list, filter, tree.version, set]);
  const explorerHead = sets === null ? <span className="t-label">{t('baro.explorer.loading')}</span>
    : 'err' in sets ? <span className="t-label">{t('baro.explorer.failed', { why: sets.err })}</span> : null;
  const resolvedOf = (kindTakes: Parameters<typeof resolve>[1], binding: Parameters<typeof resolve>[2]): Resolved | null => (set ? resolve(set, kindTakes, binding, tree) : null);
  const stateOf = (r: Resolved | null, kindTerm: string): WinState => {
    if (!r) return { k: 'ok' };
    const s = r.state;
    if (s.k === 'ok') return { k: 'say', term: 'baro.fprun.notYet', slots: { n: r.n.units }, tone: 'info' };
    if (s.k === 'empty') return { k: 'ok' };
    if (s.k === 'loading') return { k: 'say', term: 'core.state.loading', tone: 'wait' };
    if (s.k === 'over') return { k: 'say', term: 'core.state.over', slots: { n: s.n, max: s.max }, tone: 'warn', action: { term: 'core.detail.picked', run: () => setDetail(true) } };
    if (s.k === 'few') return { k: 'say', term: 'core.state.few', slots: { min: s.min } };
    if (s.k === 'unfit') return { k: 'say', term: 'core.state.unfit', slots: { n: s.refs.length }, tone: 'info' };
    void kindTerm;
    return { k: 'say', term: `core.state.${s.k}`, tone: 'warn' };
  };

  const shown = board.slots.slice(0, SHOWN[layout]);
  const anyWindow = shown.some(Boolean);
  const empty = !set || set.members.length === 0; // nothing chosen: the board says it once (UI_06 Q1)
  return (
    <div className="core-root core-frame merged" data-shell-frame="v07">
      <Ribbon tabs={tabs} head={{ app: t('baro.app'), right: (
        <button type="button" onClick={() => toTheme(th === 'dark' ? 'light' : 'dark')} data-cmd="theme">
          <Icon name={th === 'dark' ? 'moon' : 'sun'} size={16} /><span className="t-body">{t(th === 'dark' ? 'core.theme.dark' : 'core.theme.light')}</span>
        </button>) }} />
      <Explorer rows={[]} onRow={() => {}} onToggle={() => {}} head={explorerHead} filter={filter} onFilter={setFilter} filterRef={explorerFilter}>
        {source && <TreePane source={source} open={openNodes} setOpen={setOpen} members={set?.members ?? []} cur={set?.cur ?? null} pick={pick}
          onEscape={escapeStep} onEnter={() => open(KINDS.list[0].id)} onDouble={() => setDetail(true)} label={t('baro.explorer.label')} />}
      </Explorer>
      <div className="core-board-wrap" data-area="board">
        <BoardTabs tabs={boards.list.map((b, i) => ({ id: b.id, label: t('core.board.name', { n: i + 1 }) }))} active={board.id}
          onPick={(id) => act(pickBoard(view(ws.model), { host, board: id }))} onAdd={() => act(addBoard(view(ws.model), { host, board: newId() }))} />
        <Board layout={layout} over={<>
          <SayLine say={say} />
          {(!anyWindow || empty) && (
            <div className="core-board-say" data-testid="v07-board-say">
              <Icon name="s-info" size={20} />
              <span className="t-body">{anyWindow ? t('core.board.empty') : t('core.board.noWindow')}</span>
              {anyWindow && <button type="button" className="core-link t-body" onClick={() => explorerFilter.current?.focus()}>{t('core.explorer.go')}</button>}
            </div>
          )}
        </>}>
          {shown.map((id, i) => {
            const win = id ? w.windows[id] : undefined;
            const kind = win ? KINDS.get(win.kind) : undefined;
            if (!id || !win || !kind) return <section key={`empty-${i}`} className="core-win core-win-empty" aria-hidden="true" />;
            return (
              <WindowBox key={id} icon={kind.icon} name={t(kind.term)} active={focused === id} summary={rootName} count={resolvedOf(kind.takes, win.binding)?.n.units ?? 0}
                onFocus={() => { if (focused !== id) sync.focus(id); }} onClose={() => act(closeWindow(view(ws.model), { host, win: id }))} moreOff={t('baro.win.more')}
                tools={[]} state={empty ? { k: 'ok' } : stateOf(resolvedOf(kind.takes, win.binding), kind.term)} /> // (the board says it once while nothing is chosen — UI_06 Q1)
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
