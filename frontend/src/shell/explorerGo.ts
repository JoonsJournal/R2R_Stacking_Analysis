// v0.7.0 J3 (docs/v070/V070_10 1.1): the search box asks the explorer to choose a row (as a click would — no analysis is
// opened) or to filter by a text (Tab). One listener: the explorer.
export type ExplorerGo =
  | { kind: 'eq'; eq: string } | { kind: 'prod'; eq: string; product: string }
  | { kind: 'roll'; eq: string; product: string; roll: string } | { kind: 'bar'; eq: string; product: string; roll: string; uid: string }
  | { kind: 'filter'; text: string };

let listener: ((g: ExplorerGo) => void) | null = null;
let pending: ExplorerGo | null = null;
export function explorerGo(g: ExplorerGo): void {
  if (listener) listener(g); else pending = g; // (the explorer hidden: it takes it when it comes up)
}
export function onExplorerGo(f: (g: ExplorerGo) => void): () => void {
  listener = f;
  if (pending) { const p = pending; pending = null; f(p); }
  return () => { if (listener === f) listener = null; };
}
