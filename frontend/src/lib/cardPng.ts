// 검토 S7-100c · U-191 (카드 PNG): a card (HTML with SVG pictures) as one PNG — for the field, who takes cards as pictures. No library:
// the card's background, then each <svg> drawn where it sits (serialised, its colour fixed to the computed one), then each piece of
// text outside the SVGs (its own font · colour) at its place. Scale 2 for a sharp picture. Old frame safe (no core here).

const loadSvg = (svg: SVGSVGElement, color: string, font: string): Promise<HTMLImageElement> => new Promise((ok, bad) => {
  const c = svg.cloneNode(true) as SVGSVGElement;
  c.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  c.setAttribute('style', `color:${color};font-family:${font}`); // (currentColor and the font in a picture on its own — the computed ones)
  const r = svg.getBoundingClientRect();
  c.setAttribute('width', String(r.width)); c.setAttribute('height', String(r.height));
  const img = new Image();
  img.onload = () => ok(img); img.onerror = bad;
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(c))}`;
});

/** The part of `e` its scrolling boxes inside `root` let be seen (검토 S8-27c ③: a window scrolled down drew what the scroll hid —
 *  band ①'s '88' over the head's '−1.73 %p'): the boxes with overflow other than visible, from `e`'s parent up to `root`, intersected;
 *  null when nothing of it is seen. `memo` keeps each box's answer for one picture. */
export function seenRect(e: Element, root: Element, memo: Map<Element, DOMRect | null>): { l: number; t: number; r: number; b: number } | null {
  const own = e.getBoundingClientRect();
  let l = own.left, tp = own.top, r = own.right, b = own.bottom;
  for (let a = e.parentElement; a && a !== root.parentElement; a = a.parentElement) {
    let c = memo.get(a);
    if (c === undefined) { const cs = getComputedStyle(a); c = cs.overflowX !== 'visible' || cs.overflowY !== 'visible' ? a.getBoundingClientRect() : null; memo.set(a, c); }
    if (!c) continue;
    l = Math.max(l, c.left); tp = Math.max(tp, c.top); r = Math.min(r, c.right); b = Math.min(b, c.bottom);
  }
  return r - l > 0.5 && b - tp > 0.5 ? { l, t: tp, r, b } : null;
}

/** The card's picture as a canvas (the tests' way in) — null when the element has no size. */
export async function cardCanvas(el: HTMLElement, scale = 2, ratio?: number): Promise<HTMLCanvasElement | null> {
  const box = el.getBoundingClientRect();
  if (!box.width || !box.height) return null;
  // (검토 S7-108 §3-2: the content's width — the card is as wide as its window, its pictures and words are not)
  let right = 0;
  for (const e of Array.from(el.querySelectorAll<Element>('svg, [data-testid] > *, b, span, button'))) { if (e.closest('[data-png-skip]') || (e.parentElement?.closest('svg'))) continue; const r = e.getBoundingClientRect(); if (r.width && r.width < box.width * 0.95) right = Math.max(right, r.right - box.left); }
  const walk0 = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walk0.nextNode(); n; n = walk0.nextNode()) { if (!(n.textContent ?? '').trim() || n.parentElement?.closest('svg, [data-png-skip]')) continue; const rg = document.createRange(); rg.selectNodeContents(n); right = Math.max(right, rg.getBoundingClientRect().right - box.left); }
  // (S7-190b ② · 판 2: a plate card keeps its whole width and is padded to the plate's ratio — 3 : 2)
  const width0 = ratio ? box.width : Math.min(box.width, Math.ceil(right + 24) || box.width);
  const height = ratio ? Math.max(box.height, Math.round(width0 / ratio)) : box.height;
  const width = ratio ? Math.max(width0, Math.round(height * ratio)) : width0; // (a card taller than its width ÷ ratio: the sides padded)
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(width * scale); cv.height = Math.ceil(height * scale);
  const g = cv.getContext('2d');
  if (!g) return null;
  g.scale(scale, scale);
  // (the background: the card's, else the nearest one behind it)
  let bg = 'transparent', p: HTMLElement | null = el;
  while (p && (bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)')) { bg = getComputedStyle(p).backgroundColor; p = p.parentElement; }
  g.fillStyle = bg && bg !== 'rgba(0, 0, 0, 0)' ? bg : '#ffffff'; g.fillRect(0, 0, width, height);
  // (검토 S8-27c ③: each piece drawn only where its scrolling boxes show it — clipped there; hidden by a scroll: not drawn)
  const memo = new Map<Element, DOMRect | null>();
  const clipTo = (e: Element): boolean => { const v = seenRect(e, el, memo); if (!v) return false; g.save(); g.beginPath(); g.rect(v.l - box.left, v.t - box.top, v.r - v.l, v.b - v.t); g.clip(); return true; };
  // (boxes with a background or border inside the card — chips · bars)
  for (const e of Array.from(el.querySelectorAll<HTMLElement>('*'))) {
    if (e.closest('svg') || e.closest('[data-png-skip]')) continue;
    const cs = getComputedStyle(e), r = e.getBoundingClientRect();
    if (cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && r.width && r.height && clipTo(e)) { g.fillStyle = cs.backgroundColor; const rad = parseFloat(cs.borderTopLeftRadius) || 0; g.beginPath(); g.roundRect(r.left - box.left, r.top - box.top, r.width, r.height, Math.min(rad, r.height / 2)); g.fill(); g.restore(); } // (검토 S7-108 §3-3: rounded as on screen)
  }
  if (ratio) for (const e of Array.from(el.querySelectorAll<HTMLElement>('[data-plate-box]'))) { // (판 2: the panels' frames)
    const cs = getComputedStyle(e), r = e.getBoundingClientRect(), bw = parseFloat(cs.borderTopWidth) || 0;
    if (!bw || !r.width) continue;
    g.strokeStyle = cs.borderTopColor; g.lineWidth = bw; g.beginPath(); g.roundRect(r.left - box.left + bw / 2, r.top - box.top + bw / 2, r.width - bw, r.height - bw, parseFloat(cs.borderTopLeftRadius) || 0); g.stroke();
  }
  for (const svg of Array.from(el.querySelectorAll<SVGSVGElement>('svg'))) {
    if (svg.parentElement?.closest('svg')) continue;
    const r = svg.getBoundingClientRect();
    if (!clipTo(svg)) continue;
    try { g.drawImage(await loadSvg(svg, getComputedStyle(svg).color, getComputedStyle(svg).fontFamily.replace(/"/g, "'")), r.left - box.left, r.top - box.top, r.width, r.height); } catch { /* (one picture failing leaves the rest) */ }
    g.restore();
  }
  // (text outside the pictures: each text node at its place, in its element's font and colour)
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const t = (n.textContent ?? '').replace(/\s+/g, ' '), host = n.parentElement; // (검토 S7-108 §3-1: not trimmed — '6.1 µm' keeps its space)
    if (!t.trim() || !host || host.closest('svg') || host.closest('[data-png-skip]')) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    const r = range.getBoundingClientRect(), cs = getComputedStyle(host);
    if (!r.width || !clipTo(host)) continue;
    g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; g.fillStyle = cs.color; g.textBaseline = 'middle';
    if (range.getClientRects().length < 2) { g.fillText(t, r.left - box.left, r.top - box.top + r.height / 2); g.restore(); continue; }
    // (rc10 M1 · U-215: a text the box wraps — each line drawn at its own place, the lines read from the characters' own boxes;
    //  one line before drew the whole text at the box's middle, the two lines over each other)
    const raw = n.textContent ?? '', one = document.createRange(), tops: number[] = [], at: { x: number; y: number }[] = [];
    for (let i = 0; i < raw.length; i++) { one.setStart(n, i); one.setEnd(n, i + 1); const c = one.getBoundingClientRect(); tops.push(c.height && raw[i].trim() ? c.top : NaN); at.push({ x: c.left, y: c.top + c.height / 2 }); }
    for (const [s, e] of lineRuns(tops, (parseFloat(cs.fontSize) || 12) / 2)) {
      let j = s; while (j < e && !Number.isFinite(tops[j])) j++;
      if (j >= e) continue;
      g.fillText(raw.slice(j, e).replace(/\s+/g, ' ').trimEnd(), at[j].x - box.left, at[j].y - box.top);
    }
    g.restore();
  }
  return cv;
}

/** The lines of a wrapped text from its characters' tops (NaN = a space or a box-less character — kept with the line it is in):
 *  a new line where a top is below the line's first top by more than `tol` → [start, end) runs covering every character. */
export function lineRuns(tops: number[], tol: number): [number, number][] {
  const out: [number, number][] = [];
  let s = 0, top = NaN;
  for (let i = 0; i < tops.length; i++) {
    const v = tops[i];
    if (!Number.isFinite(v)) continue;
    if (!Number.isFinite(top)) { top = v; continue; }
    if (v - top > tol) { out.push([s, i]); s = i; top = v; }
  }
  if (tops.length) out.push([s, tops.length]);
  return out;
}

/** Save the card as `<name>.png`. */
export async function saveCardPng(el: HTMLElement, name: string, ratio?: number): Promise<boolean> {
  const cv = await cardCanvas(el, 2, ratio);
  if (!cv) return false;
  const a = document.createElement('a'); a.download = `${name}.png`; a.href = cv.toDataURL('image/png'); a.click();
  return true;
}
