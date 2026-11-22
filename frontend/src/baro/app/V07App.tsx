// The new frame (2판) of this app — stage 4 step 2 ①: the frame's skeleton, the board and the window registry on the
// real workspace model (core/ws — this browser's storage, start without waiting) and the bus (core/sync — other tabs
// follow). Opened only as the third frame value `?shell=v07` until G4 (ARCH_07 6.1-가). The explorer's tree (step 2 ②)
// and the detail pane · ribbon · search (③) come next; until then they say so, never stand empty.
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Board, BoardTabs, DetailPane, Explorer, Icon, Ribbon, SayLine, StatusLine, TipHost, WindowBox, type Button, type Row, type Tab } from '../../core/frame';
import { newId } from '../../core/platform';
import { apply, type Theme } from '../../core/style/theme';
import { openChannel, openSync, type Sync } from '../../core/sync';
import { t } from '../../core/terms';
import { addBoard, boardsOf, closeWindow, openWindow, pickBoard, setLayout, SHOWN, type Layout } from '../../core/ws/board';
import { load } from '../../core/ws/load';
import { K, openWs, value, type Change, type Ws } from '../../core/ws/model';
import { view } from '../../core/ws/view';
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

  const rows: Row[] = sets && 'list' in sets
    ? sets.list.filter((d) => !filter || d.name.toLowerCase().includes(filter.toLowerCase())).map((d) => ({ key: d.id, depth: 0, label: d.name, icon: 'o-db', count: d.n_bars, leaf: true }))
    : [];
  const explorerHead = (
    <span className="t-label" data-testid="v07-explorer-note">
      {sets === null ? t('baro.explorer.loading') : 'err' in sets ? t('baro.explorer.failed', { why: sets.err }) : t('baro.explorer.notYet')}
    </span>
  );

  const shown = board.slots.slice(0, SHOWN[layout]);
  const anyWindow = shown.some(Boolean);
  const target = value<string>(ws.model, K.groupTarget(GROUP));
  const empty = !target; // no set yet — the explorer's tree is step 2 ②
  return (
    <div className="core-root core-frame merged" data-shell-frame="v07">
      <Ribbon tabs={tabs} head={{ app: t('baro.app'), right: (
        <button type="button" onClick={() => toTheme(th === 'dark' ? 'light' : 'dark')} data-cmd="theme">
          <Icon name={th === 'dark' ? 'moon' : 'sun'} size={16} /><span className="t-body">{t(th === 'dark' ? 'core.theme.dark' : 'core.theme.light')}</span>
        </button>) }} />
      <Explorer rows={rows} onRow={() => {}} onToggle={() => {}} head={explorerHead} filter={filter} onFilter={setFilter} filterRef={explorerFilter} />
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
              <WindowBox key={id} icon={kind.icon} name={t(kind.term)} active={focused === id} summary="" count={0}
                onFocus={() => { if (focused !== id) sync.focus(id); }} onClose={() => act(closeWindow(view(ws.model), { host, win: id }))} moreOff={t('baro.win.more')}
                tools={[]} state={empty ? { k: 'ok' } : { k: 'say', term: kind.term, tone: 'info' }} /> // (the board says it once while nothing is chosen — UI_06 Q1)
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
