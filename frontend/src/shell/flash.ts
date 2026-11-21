// v0.7.0 B-3: a ribbon button that takes the viewer to a place on the screen (the matrix, the indices, the verdict …)
// scrolls there AND marks it for a moment — when it is already in view the press would otherwise show nothing.
export function showPlace(el: Element | null | undefined): void {
  if (!el) return;
  if (el instanceof HTMLDetailsElement) el.open = true;
  el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  el.classList.remove('ns-flash');
  void (el as HTMLElement).offsetWidth; // (restart the mark when pressed again)
  el.classList.add('ns-flash');
  window.setTimeout(() => el.classList.remove('ns-flash'), 1200);
}
