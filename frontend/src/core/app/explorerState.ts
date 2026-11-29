// The explorer's memory per frame and the source the app makes (review S4-14 — FrameApp split; UI_07): open nodes per
// root · filters · sort · width · shown (the name text is not kept — E-22).
import { useMemo, useRef, useState } from 'react';
import type { TreeSource } from '../frame/TreePane';
import { keyOf } from '../targets/types';
import type { AppDef } from './def';
import type { RootsState } from './roots';
import type { Selection } from './selection';
import type { World } from './world';

export type ExplorerState = {
  source: TreeSource | null;
  shown: boolean; width?: number;
  openNodes: string[]; setOpen(keys: string[]): void;
  toggleShown(): void;
  filterRef: { current: HTMLInputElement | null };
};

export function useExplorer(def: AppDef, W: World, S: Selection, roots: RootsState, rootsChanged: { current: (() => void) | null }) {
  const [filter, setFilter] = useState('');
  const [panel, setPanel] = useState(false);
  const filterRef = useRef<HTMLInputElement | null>(null);
  const ex = W.side.explorer ?? {};
  const put = (more: NonNullable<typeof W.side.explorer>) => W.putSide('explorer', more);
  const { root, rootName } = S;
  const list = roots && 'list' in roots ? roots.list : [];
  const filters = ex.filters ?? {};
  const sorts = def.sorts ?? [];
  const sort = ex.sort ?? sorts[0]?.id ?? '';
  const source = useMemo(() => (root ? def.explorer({ root, rootName, roots: list, filter, filters, sort, go: S.switchRoot, fence: S.fence }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [def, root, rootName, list, filter, JSON.stringify(filters), sort, def.tree.version, S.set]);
  rootsChanged.current = () => { if (source && root) source.reread(def.tree.rootRef(root)); };
  const openNodes = root ? ex.open?.[root] ?? [keyOf(def.tree.rootRef(root))] : [];
  const state: ExplorerState = {
    source, shown: ex.shown !== false, width: ex.width, openNodes, filterRef,
    setOpen: (keys) => { if (root) put({ open: { ...ex.open, [root]: keys } }); },
    toggleShown: () => put({ shown: ex.shown === false }),
  };
  const view = { filter, setFilter, panel, setPanel, filters, sorts, sort, put, ex, list };
  return { state, view };
}
