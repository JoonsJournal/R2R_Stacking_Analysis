// A tooltip for a place that is not an element — a window's drawing (step 8: `hit` → the lines of what is under the
// pointer). The frame's one TipHost takes it: shown after the same delay the first time, then it follows the pointer at
// once; null closes it.
import type { TipText } from './tipProps';

let toHost: ((t: TipText | null, x: number, y: number) => void) | null = null;
export function tipAt(t: TipText | null, x = 0, y = 0): void { toHost?.(t, x, y); }
/** TipHost only: who shows it (null when it goes). */
export function setTipHost(f: typeof toHost): void { toHost = f; }

const SVG = 'http://www.w3.org/2000/svg';
/** S4-60 (ㄱ): a window body's own browser tooltips become the frame's — on the way to the pointer (or the focus), each
 *  element from there up to its window's body (`.core-win-body`) with a `title` gives it to `data-tip` (the browser's
 *  tooltip goes), and an SVG `<title>` child gives its words to its parent's `data-tip` (its text emptied — the node
 *  stays the part's: a later render writes it again and it is taken again). The body's code is not changed; outside a
 *  window's body nothing is touched (the old frame has no window body). A `data-tip` the part gave itself stays. */
export function adoptTitles(from: EventTarget | null): void {
  if (!(from instanceof Element)) return;
  const body = from.closest('.core-win-body');
  if (!body) return;
  const give = (el: Element, words: string) => {
    if (el.hasAttribute('data-tip') && el.getAttribute('data-tip-from') !== 'title') return; // (the part's own)
    el.setAttribute('data-tip', words); el.setAttribute('data-tip-from', 'title');
  };
  for (let el: Element | null = from; el && el !== body; el = el.parentElement) {
    const t = el.getAttribute('title');
    if (t != null) { if (t) give(el, t); el.removeAttribute('title'); }
    for (const c of el.children) {
      if (c.namespaceURI !== SVG || c.localName !== 'title' || !c.textContent) continue;
      give(el, c.textContent);
      for (const n of c.childNodes) if (n.nodeType === Node.TEXT_NODE) n.nodeValue = '';
    }
  }
}
