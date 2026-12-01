// The boards of this frame (review S4-14 — FrameApp split): which one, its layout, opening a window (a full board
// opens a new one — said), changing the layout (windows that do not fit move to a new board — said), adding one.
import { newId } from '../platform';
import { t } from '../terms';
import { addBoard, boardsOf, closeBoard, openWindow, pickBoard, placeWindow, renameBoard, setLayout, setRatio, type Layout } from '../ws/board';
import { K, type Change } from '../ws/model';
import { view, type Workspace } from '../ws/view';
import { GROUP } from './selection';
import type { World } from './world';

export function useBoards(W: World) {
  const boards = boardsOf(W.w, W.host);
  const board = boards.list.find((b) => b.id === boards.active) ?? boards.list[0];
  const layout: Layout = board.layout;
  return {
    boards, board, layout,
    /** Open a window of a kind; `seed` — its first options (the ones carried from the window it is opened from). */
    open: (kind: string, seed?: (w: Workspace, win: string) => Change[], at?: Record<string, unknown>) => { // (at: the group's view values it opens on — review S7-57b #6)
      const w = view(W.ws.model);
      const r = openWindow(w, { host: W.host, kind, group: GROUP, win: newId(), newBoard: newId() });
      W.act([...r.changes, ...(seed?.(w, r.win) ?? []), ...Object.entries(at ?? {}).map(([key, value]) => ({ key: K.groupView(GROUP, key), value }))]);
      if (r.newBoard) W.setSay({ text: t('core.say.newBoard') });
      W.sync.focus(r.win);
    },
    toLayout: (l: Layout) => {
      const r = setLayout(view(W.ws.model), { host: W.host, board: board.id, layout: l, newBoard: newId() });
      W.act(r.changes);
      if (r.moved.length) W.setSay({ text: t('core.say.movedBoard', { n: r.moved.length }) });
    },
    add: () => W.act(addBoard(view(W.ws.model), { host: W.host, board: newId() })),
    /** F1: close a board (the active one by default) — not the last. */
    close: (id?: string) => { const c = closeBoard(view(W.ws.model), { host: W.host, board: id ?? board.id, keep: [GROUP] }); if (c) W.act(c); },
    pick: (id: string) => W.act(pickBoard(view(W.ws.model), { host: W.host, board: id })),
    /** 5단계 차례 8 걸음 3: a window to another slot of this board (the two change places) or to another board (a full one: said). */
    place: (win: string, to: { slot?: number; board?: string }) => {
      const r = placeWindow(view(W.ws.model), { host: W.host, win, board: to.board ?? board.id, slot: to.slot });
      if (r.full) W.setSay({ text: t('core.say.boardFull') }); else if (r.changes.length) W.act(r.changes);
    },
    /** 5단계 차례 8 걸음 2: the active board's splits (one act when a drag is let go — half and half: none). */
    ratio: (r: [number, number]) => { const c = setRatio(view(W.ws.model), { host: W.host, board: board.id, ratio: r }); if (c.length) W.act(c); },
    /** 5단계 차례 8 걸음 1: a board's name (empty: back to "작업판 n"). */
    rename: (id: string, name: string) => { const c = renameBoard(view(W.ws.model), { host: W.host, board: id, name }); if (c.length) W.act(c); },
  };
}
export type Boards = ReturnType<typeof useBoards>;
