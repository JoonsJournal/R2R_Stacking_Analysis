// RC5 4 the common bar axis of ③'s analysis tabs as a hook: the chosen rolls' bars (GET /equipments/{eq}/bars — the
// one list every tab uses), the width mode and the zoom shared through the store, the plot width from the tab's box.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { useAsync } from '../hooks';
import { useUI } from '../store';
import { useWinView } from './winView';
import { useWinStore } from './winStore';
import { keepSpanNext } from './link';
import { AXIS_L, AXIS_R, type AxisBar, axisBars, type BarAxis, makeAxis } from './barAxis';
import { store as keep } from './browserStore';
import { type NavSpec, useChartNav } from './useChartNav';

export function useRollAxis(eq: string, product: string | null, rolls: string[]): {
  axis: BarAxis | null; box: (el: HTMLElement | null) => void; boxW: number;
} {
  const { axisMode: mode, zoom, dataset } = useWinView(); // (v0.7 step 4: a 2판 window's group and data set — the old frame's store without a host)
  const [list] = useAsync(() => (rolls.length ? api.bars(eq, product, dataset) : Promise.resolve(null)), [eq, product, dataset]);
  const [boxW, setBoxW] = useState(0);
  const ro = useRef<ResizeObserver | null>(null);
  const box = useCallback((el: HTMLElement | null) => {
    ro.current?.disconnect();
    if (!el) return;
    ro.current = new ResizeObserver(() => setBoxW(Math.floor(el.clientWidth)));
    ro.current.observe(el);
    setBoxW(Math.floor(el.clientWidth));
  }, []);
  useEffect(() => () => ro.current?.disconnect(), []);
  const bars = useMemo<AxisBar[]>(() => axisBars((list?.bars ?? []).map((b) => ({
    uid: b.uid, label: b.label, roll_id: b.roll_id, n_layers: b.n_layers, start: b.start_time, ng: b.status === 'ng', restart: b.restarts > 0,
  })), rolls), [list, rolls.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const plotW = Math.max(200, boxW - AXIS_L - AXIS_R);
  const axis = useMemo(() => (bars.length && boxW ? makeAxis(bars, mode, plotW, zoom) : null), [bars, mode, plotW, zoom, boxW]);
  return { axis, box, boxW };
}

export function setAxisMode(m: 'layers' | 'equal'): void {
  keep('ui.rollAxisMode', m === 'layers' ? null : m);
  useUI.getState().set({ rollAxisMode: m });
}

/** RC5 2.5 the controls of a ③ tab on the common axis (useChartNav in axis units): the zoom key + wheel zooms the bars
 *  (shared by the tabs), Shift + wheel / a drag moves them, Home = all, ← → a bar; a click selects the bar under the
 *  mouse (`onPick`), a double click opens it in ④ (`onOpen`). `plotLeft` = the plot's left edge (page px). */
export function useAxisNav(axis: BarAxis | null, name: string, plotLeft: () => number,
  on: { onPick?: (uid: string) => void; onOpen?: (uid: string) => void; onSpan?: (a: string, b: string) => void; span?: [string, string] | null | (() => [string, string] | null) },
  more: Pick<NavSpec, 'onValueZoom' | 'valueAt' | 'valueZone' | 'onContext' | 'onClear' | 'hasSelection' | 'onHomeAll'> = {}) { // (RC7 3-1: the run chart's other operations)
  const S = useWinStore(); // (5단계 차례 5: a 2판 window's store — its zoom the group's; the old frame: the app store, as before)
  const zoom = S((s) => s.rollZoom);
  const tool = S((s) => s.axisTool);
  const uid = (u: number) => axis?.bars[Math.max(0, Math.min(axis.bars.length - 1, Math.floor(u)))]?.uid ?? null;
  return useChartNav({
    axis: 'x', full: [0, Math.max(1, axis?.bars.length ?? 1)], range: zoom, minSpan: 0.5, name,
    setRange: (r) => S.getState().set({ rollZoom: r }), unitAt: (cx) => (axis ? axis.u(cx - plotLeft()) : 0),
    tool: on.onSpan ? tool : tool === 'select' ? 'pan' : tool, setTool: (t) => S.getState().set({ axisTool: t }), // (RC7 3-5: [선택 | 이동 | 확대·축소] of the tabs; select = a drag picks a bar range)
    onSpan: on.onSpan ? (a, b) => { const x = uid(Math.min(a, b)), y = uid(Math.max(a, b) - 1e-6); if (x && y) on.onSpan?.(x, y); } : undefined,
    onPoint: (u) => {  // RC8 묶음 B (U-7): with a span, a click outside it chooses nothing; inside, the bar is chosen and the span stays
      const k = uid(u);
      if (!k) return;
      const sp = typeof on.span === 'function' ? on.span() : on.span; // (a getter: the span at the click, not at the last render)
      if (sp && axis) {
        const i = axis.index.get(k), a = axis.index.get(sp[0]), b = axis.index.get(sp[1]);
        if (i == null || a == null || b == null || i < Math.min(a, b) || i > Math.max(a, b)) return;
        keepSpanNext();
      }
      on.onPick?.(k);
    }, onOpen: (u) => { const k = uid(u); if (k) on.onOpen?.(k); },
    onStep: (dir) => { if (!axis || !zoom) return; const w = zoom[1] - zoom[0], a = Math.max(0, Math.min(axis.bars.length - w, zoom[0] + dir)); S.getState().set({ rollZoom: [a, a + w] }); },
    ...more,
  });
}
