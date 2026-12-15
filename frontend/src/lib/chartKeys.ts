// S7-174a: the 2D charts' gestures and keys as one table (useChartNav — the hook reads them; this names them for the key help).
// Every handler of NavSpec has a row (a test reads the hook's source: none left out). 'zoom' = the zoom key (Ctrl · ⌘ on a Mac).
export type ChartKey = { keys: string; term: string; on: string[] };
export const CHART_KEYS: ChartKey[] = [
  { keys: 'zoom + wheel', term: 'baro.keys.c.zoom', on: ['onValueZoom', 'valueZone', 'valueAt'] },
  { keys: 'Shift + wheel', term: 'baro.keys.c.pan', on: [] },
  { keys: 'drag', term: 'baro.keys.c.drag', on: ['onSpan', 'onOpenSpan', 'onValuePan'] },
  { keys: 'click', term: 'baro.keys.c.click', on: ['onPoint'] },
  { keys: 'double click', term: 'baro.keys.c.double', on: ['onOpen'] },
  { keys: 'Enter', term: 'baro.keys.c.enter', on: ['onEnter'] },
  { keys: '← →', term: 'baro.keys.c.step', on: ['onStep', 'onNudge'] },
  { keys: '↑ ↓ (Shift ± 10)', term: 'baro.keys.c.layer', on: ['onLayer'] },
  { keys: 'Shift + ← →', term: 'baro.keys.c.span', on: ['onSpanStep'] },
  { keys: 'Home', term: 'baro.keys.c.home', on: ['onHomeAll'] },
  { keys: 'Esc', term: 'baro.keys.c.esc', on: ['onClear', 'hasSelection'] },
  { keys: 'right click', term: 'baro.keys.c.context', on: ['onContext'] },
  { keys: 'Shift + F10', term: 'baro.keys.c.menu', on: ['onMenuKey'] },
  { keys: 'zoom + C', term: 'baro.keys.c.copy', on: ['onCopy'] },
  { keys: 'Z', term: 'baro.keys.c.spanZoom', on: ['onSpanZoom'] }, // (검토 S8-8 R-3: the span chosen by a drag → zoomed to it · [⤢ 확대] at its end)
];
