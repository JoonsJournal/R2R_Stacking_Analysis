// v0.7.0 G3: whether the explorer is shown (this browser) — 보기 › 탐색기 and its own close button
import { useSyncExternalStore } from 'react';
import { store, stored } from '../lib/browserStore';

const subs = new Set<() => void>();
let shown = stored('explorer.shown') !== '0';
export function explorerShown(): boolean { return shown; }
export function setExplorerShown(v: boolean): void { shown = v; store('explorer.shown', v ? null : '0'); subs.forEach((f) => f()); }
export function useExplorerShown(): boolean { return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, explorerShown, explorerShown); }

