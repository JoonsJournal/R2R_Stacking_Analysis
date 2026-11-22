// core/ws: the workspace model — keys, the per-key order, storage by the acting window only, start without waiting,
// shapes (docs/v070/arch/ARCH_01).
export { busKind, K, live, merge, needed, openWs, part, unpart, value, type Applied, type Change, type Entry, type Envelope, type Model, type Ws } from './model';
export { load, SHAPE_MARK, type Loaded, type Up } from './load';
export { targetChanges, targetsOf, view, type Host, type Place, type Win, type WinHead, type Workspace } from './view';
