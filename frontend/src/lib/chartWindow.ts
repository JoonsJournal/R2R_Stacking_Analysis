// RC6 MULTIWINDOW 1 · 2-3: ③ 층 히트맵 · 품질 사슬 · Datum 추세 in three places, as the FP 연속 차트 since rc5 — the
// analysis tab (붙이기), a floating window over ③, or its own browser window (/roll-chart?kind=…, a second monitor). The
// separate window takes ③'s rolls (fprunCtx, 맥락 — the main window decides, 📌 keeps its own) and shares the pointer and
// the view through lib/link. Where each chart is shown is kept in this browser.
import { useUI } from '../store';
import { store as keep } from './browserStore';
import type { FprunPlace } from './fprunWindow';

export type ChartKind = 'layers' | 'chain' | 'datum' | 'trend';
export const CHART_KINDS: ChartKind[] = ['layers', 'chain', 'datum', 'trend'];
export const CHART_TITLE: Record<ChartKind, string> = { layers: '층 히트맵', chain: '품질 사슬', datum: 'Datum 추세', trend: '롤 경향' }; // (RC6 4-1 롤 경향)
const CHANNEL = 'r2r-fprun'; // (the rolls already go this way to the FP run's separate window)

export function chartPlaceOf(kind: ChartKind): FprunPlace { return useUI.getState().chartPlace[kind] ?? 'dock'; }

export function setChartPlace(kind: ChartKind, p: FprunPlace): void {
  const all = { ...useUI.getState().chartPlace, [kind]: p };
  if (p === 'dock') delete all[kind];
  keep('ui.chartPlace', Object.keys(all).length ? JSON.stringify(all) : null);
  useUI.getState().set({ chartPlace: all });
  if (p === 'detach') openChartDetached(kind);
}

export function openChartDetached(kind: ChartKind): Window | null {
  const c = useUI.getState().fprunCtx;
  if (!c) return null;
  const q = new URLSearchParams({ kind, eq: c.eq, rolls: c.rolls.join(',') });
  if (c.product) q.set('product', c.product);
  if (c.dataset) q.set('dataset', c.dataset);
  if (c.sel) q.set('sel', c.sel);
  const w = window.open(`/roll-chart?${q}`, `r2r-chart-${kind}`, 'popup,width=1500,height=800');
  if (w) { const t = setInterval(() => { if (!w.closed) return; clearInterval(t); if (chartPlaceOf(kind) === 'detach') setChartPlace(kind, 'dock'); }, 1000); } // (closed: the chart comes back — RB5)
  return w;
}

/** The separate window gives its chart back (float or dock) and closes. */
export function backFromChartDetached(kind: ChartKind, p: FprunPlace): void {
  if (p === 'detach') return;
  if (typeof BroadcastChannel !== 'undefined') { const ch = new BroadcastChannel(CHANNEL); ch.postMessage({ from: 'detached', place: p, kind }); ch.close(); }
  window.close();
}
