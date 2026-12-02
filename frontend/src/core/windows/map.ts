// The frame's map of operations (UI_02 B-1 ~ B-27 · ARCH_05 6.6 · U-43 — stage 4 step 12 · review S4-54): what a press
// does in every window; a window kind lists only where it does otherwise (`WindowKind.map`). The window's [?] shows both.
// The rows UI_02 leaves without work (오른쪽 끌기 · Delete · F2) are not listed.
export const FRAME_MAP: { keys: string; does: string }[] = [
  { keys: 'core.map.k.click', does: 'core.map.click' },
  { keys: 'core.map.k.ctrlClick', does: 'core.map.ctrlClick' },
  { keys: 'core.map.k.shiftClick', does: 'core.map.shiftClick' },
  { keys: 'core.map.k.dbl', does: 'core.map.dbl' },
  { keys: 'core.map.k.menu', does: 'core.map.menu' },
  { keys: 'core.map.k.drag', does: 'core.map.drag' },
  { keys: 'core.map.k.pan', does: 'core.map.pan' },
  { keys: 'core.map.k.ctrlDrag', does: 'core.map.ctrlDrag' },
  { keys: 'core.map.k.wheel', does: 'core.map.wheel' },
  { keys: 'core.map.k.ctrlWheel', does: 'core.map.ctrlWheel' },
  { keys: 'core.map.k.shiftWheel', does: 'core.map.shiftWheel' },
  { keys: 'Esc', does: 'core.map.esc' },
  { keys: 'Enter', does: 'core.map.enter' },
  { keys: 'core.map.k.arrows', does: 'core.map.arrows' },
  { keys: 'core.map.k.ctrlArrows', does: 'core.map.ctrlArrows' },
  { keys: 'core.map.k.shiftArrows', does: 'core.map.shiftArrows' },
  { keys: 'core.map.k.pages', does: 'core.map.pages' },
  { keys: 'Home', does: 'core.map.home' },
  { keys: 'Ctrl+A', does: 'core.map.all' },
  { keys: 'Ctrl+C', does: 'core.map.copy' },
  { keys: 'Ctrl+K', does: 'core.map.find' },
  { keys: 'Ctrl+.', does: 'core.map.detail' },
  // rc5 #1 창과 탭 (S9a §3-4 — the window's place, the same in every window)
  { keys: 'core.map.k.tab', does: 'core.map.tab' },
  { keys: 'core.map.k.tabDrag', does: 'core.map.tabDrag' },
  { keys: 'core.map.k.head', does: 'core.map.head' },
  { keys: 'Alt+PageDown · Alt+PageUp', does: 'core.map.winStep' },
];

/** The grid kinds' map (UI_02 2.2b — rows × cells of a process's things): one object every grid kind lists as its `map` —
 *  only where a grid does otherwise than the frame's (5단계 차례 3-가 걸음 10). */
export const GRID_MAP: { keys: string; does: string }[] = [
  { keys: 'core.map.k.ctrlWheel', does: 'core.map.grid.ctrlWheel' },
  { keys: 'core.map.k.drag', does: 'core.map.grid.drag' },
  { keys: 'core.map.k.grid.updown', does: 'core.map.grid.updown' },
  { keys: 'core.map.k.grid.zoom', does: 'core.map.grid.zoom' },
];
