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

/** The card's picture as a canvas (the tests' way in) — null when the element has no size. */
export async function cardCanvas(el: HTMLElement, scale = 2): Promise<HTMLCanvasElement | null> {
  const box = el.getBoundingClientRect();
  if (!box.width || !box.height) return null;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(box.width * scale); cv.height = Math.ceil(box.height * scale);
  const g = cv.getContext('2d');
  if (!g) return null;
  g.scale(scale, scale);
  // (the background: the card's, else the nearest one behind it)
  let bg = 'transparent', p: HTMLElement | null = el;
  while (p && (bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)')) { bg = getComputedStyle(p).backgroundColor; p = p.parentElement; }
  g.fillStyle = bg && bg !== 'rgba(0, 0, 0, 0)' ? bg : '#ffffff'; g.fillRect(0, 0, box.width, box.height);
  // (boxes with a background or border inside the card — chips · bars)
  for (const e of Array.from(el.querySelectorAll<HTMLElement>('*'))) {
    if (e.closest('svg') || e.closest('[data-png-skip]')) continue;
    const cs = getComputedStyle(e), r = e.getBoundingClientRect();
    if (cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && r.width && r.height) { g.fillStyle = cs.backgroundColor; g.fillRect(r.left - box.left, r.top - box.top, r.width, r.height); }
  }
  for (const svg of Array.from(el.querySelectorAll<SVGSVGElement>('svg'))) {
    if (svg.parentElement?.closest('svg')) continue;
    const r = svg.getBoundingClientRect();
    try { g.drawImage(await loadSvg(svg, getComputedStyle(svg).color, getComputedStyle(svg).fontFamily.replace(/"/g, "'")), r.left - box.left, r.top - box.top, r.width, r.height); } catch { /* (one picture failing leaves the rest) */ }
  }
  // (text outside the pictures: each text node at its place, in its element's font and colour)
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const t = (n.textContent ?? '').trim(), host = n.parentElement;
    if (!t || !host || host.closest('svg') || host.closest('[data-png-skip]')) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    const r = range.getBoundingClientRect(), cs = getComputedStyle(host);
    if (!r.width) continue;
    g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; g.fillStyle = cs.color; g.textBaseline = 'middle';
    g.fillText(t, r.left - box.left, r.top - box.top + r.height / 2);
  }
  return cv;
}

/** Save the card as `<name>.png`. */
export async function saveCardPng(el: HTMLElement, name: string): Promise<boolean> {
  const cv = await cardCanvas(el);
  if (!cv) return false;
  const a = document.createElement('a'); a.download = `${name}.png`; a.href = cv.toDataURL('image/png'); a.click();
  return true;
}
