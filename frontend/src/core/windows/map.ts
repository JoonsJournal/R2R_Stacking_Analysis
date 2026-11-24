// The frame's map of operations (ARCH_05 6.6 · UI_02 · U-43 — stage 4 step 12): what a press does in every window; a
// window kind adds only what it does otherwise or more (`WindowKind.map`). The window's [?] shows both.
export const FRAME_MAP: { keys: string; does: string }[] = [
  { keys: 'core.map.k.click', does: 'core.map.click' },
  { keys: 'core.map.k.ctrlClick', does: 'core.map.ctrlClick' },
  { keys: 'core.map.k.dbl', does: 'core.map.dbl' },
  { keys: 'Enter', does: 'core.map.enter' },
  { keys: 'core.map.k.menu', does: 'core.map.menu' },
  { keys: 'Esc', does: 'core.map.esc' },
  { keys: 'Ctrl+K', does: 'core.map.find' },
  { keys: 'Ctrl+.', does: 'core.map.detail' },
];
