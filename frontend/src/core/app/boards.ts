// The boards of this frame (review S4-14 — FrameApp split): which one, its layout, opening a window (a full board
// opens a new one — said), changing the layout (windows that do not fit move to a new board — said), adding one.
import { newId } from '../platform';
import { t } from '../terms';
import { addBoard, boardsOf, openWindow, pickBoard, setLayout, type Layout } from '../ws/board';
import { view } from '../ws/view';
import { GROUP } from './selection';
import type { World } from './world';

export function useBoards(W: World) {
  const boards = boardsOf(W.w, W.host);
  const board = boards.list.find((b) => b.id === boards.active) ?? boards.list[0];
  const layout: Layout = board.layout;
  return {
    boards, board, layout,
    open: (kind: string) => {
      const r = openWindow(view(W.ws.model), { host: W.host, kind, group: GROUP, win: newId(), newBoard: newId() });
      W.act(r.changes);
      if (r.newBoard) W.setSay({ text: t('core.say.newBoard') });
      W.sync.focus(r.win);
    },
    toLayout: (l: Layout) => {
      const r = setLayout(view(W.ws.model), { host: W.host, board: board.id, layout: l, newBoard: newId() });
      W.act(r.changes);
      if (r.moved.length) W.setSay({ text: t('core.say.movedBoard', { n: r.moved.length }) });
    },
    add: () => W.act(addBoard(view(W.ws.model), { host: W.host, board: newId() })),
    pick: (id: string) => W.act(pickBoard(view(W.ws.model), { host: W.host, board: id })),
  };
}
export type Boards = ReturnType<typeof useBoards>;
