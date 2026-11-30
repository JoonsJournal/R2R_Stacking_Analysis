// The measuring script for screens (docs/v070/ui/UI_01 7 · V070_S3 4): text sizes, brightness levels, contrast on the
// colour actually painted behind, the frame's own text count, the real font, canvas text. Headless Chrome.
// Run: NODE_PATH=frontend/node_modules node scripts/ui_measure.cjs <base-url> <out-dir> [shot …]
//   a shot = name:width:height:query  e.g.  d1920:1920:1065:theme=dark&layout=four
// SETUP=<module> (optional): `async (page, query) => …` brings the page into its scene after it loads (the 2판 frame:
// scripts/v07_scenes.cjs). PREFIX=<text> names the photos (default S3_4_).
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)
const fs = require('fs');
const path = require('path');

const [base, outDir, ...shots] = process.argv.slice(2);
const SETUP = process.env.SETUP ? require(path.resolve(process.env.SETUP)) : null;
const PREFIX = process.env.PREFIX ?? 'S3_4_';
if (!base || !outDir || !shots.length) { console.error('usage: ui_measure.cjs <base-url> <out-dir> name:w:h:query …'); process.exit(2); }

/** Before any page script: wrap fillText to record text · font · colour · the colour already painted under it. */
function captureCanvasText() {
  const rec = (window.__fill = []);
  const orig = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
    try {
      const t = this.getTransform();
      const px = Math.round(t.a * x + t.e), py = Math.round(t.d * y + t.f);
      let under = null;
      try { const d = this.getImageData(Math.max(0, px - 2), Math.max(0, py), 1, 1).data; under = [d[0], d[1], d[2], d[3]]; } catch { /* tainted */ }
      rec.push({ text: String(text).slice(0, 40), font: this.font, color: String(this.fillStyle), under, canvas: this.canvas, scale: t.a });
    } catch { /* never break the page */ }
    return orig.call(this, text, x, y, ...rest);
  };
}

function measureInPage() {
  // review S3-38 — the closed list of 12 px roles (docs/v070/ui/UI_01 3.4; grows only through review). [role, selector]
  const SMALL_ROLES = [
    ['frame-tick', '.t-tick'],                 // scale · unit · count · group name · status line · the toolbar's side note (frame)
    ['range', '.fprun-label .muted'],          // a chart row's value range
    ['strip-name', '.fprun-rowname'],          // a small strip's name (기울기 · Datum · 흔들림)
    ['symbol', 'text[data-testid="fprun-rt-out"], .core-chip.t-mark, .core-row-mark'], // marks: outlier symbols · the sync tag
  ];
  const hex = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(',').map((x) => parseFloat(x)); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const parseVar = (name) => { const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); const d = document.createElement('div'); d.style.color = v; document.body.appendChild(d); const c = hex(getComputedStyle(d).color); d.remove(); return c; };
  const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const over = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
  const bgOf = (el) => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) { const c = hex(getComputedStyle(e).backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; } }
    let col = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = layers.length - 1; i >= 0; i--) col = layers[i].a >= 1 ? layers[i] : over(layers[i], col);
    return col;
  };
  const levels = { 'text-1': parseVar('--text-1'), 'text-2': parseVar('--text-2'), 'text-3': parseVar('--text-3'), 'text-off': parseVar('--text-off') };
  const same = (a, b) => a && b && Math.abs(a.r - b.r) < 1 && Math.abs(a.g - b.g) < 1 && Math.abs(a.b - b.b) < 1;
  const nodes = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent.trim()) continue;
    const el = n.parentElement; const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) === 0) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
    // (5단계 차례 5: SVG text shows its `fill`, not its `color` — rc8's charts set fill="#1C1F24" by hand; read as `color`, dark
    //  text on the dark theme passed unseen)
    const svgText = el instanceof SVGElement && cs.fill && cs.fill !== 'none' && !cs.fill.startsWith('url');
    const c = hex(svgText ? cs.fill : cs.color); const level = Object.keys(levels).find((k) => same(c, levels[k])) ?? 'other';
    const off = !!el.closest('[disabled], .t-off');
    const area = el.closest('[data-area]')?.getAttribute('data-area') ?? null;
    // review S3-38: 12 px only for a closed list of roles (UI_01 3.4), found by declaration (class) — never by size
    const small = SMALL_ROLES.find(([, sel]) => el.closest(sel))?.[0] ?? null;
    const tick = !!small;
    nodes.push({ text: n.textContent.trim().slice(0, 40), size: parseFloat(cs.fontSize), weight: parseInt(cs.fontWeight, 10), level, off, area,
      contrast: Math.round(ratio(c, bgOf(el)) * 100) / 100, font: cs.fontFamily.split(',')[0].replace(/["']/g, ''), tick, small });
  }
  // canvas text: from the fillText capture (every chart), else what the mock charts logged
  const toRgb = (s) => { const d = document.createElement('div'); d.style.color = s; document.body.appendChild(d); const c = hex(getComputedStyle(d).color); d.remove(); return c; };
  const latest = new Map();
  for (const f of window.__fill ?? []) {
    if (!f.canvas.isConnected) continue;
    const r = f.canvas.getBoundingClientRect();
    if (r.width === 0 || r.bottom < 0 || r.top > innerHeight) continue;
    latest.set(`${f.text}|${f.font}|${f.color}`, f); // the same text drawn again on a redraw counts once
  }
  const canvas = [...latest.values()].map((f) => {
    const m = /(?:(bold|[6-9]00)\s+)?(\d+(?:\.\d+)?)px/.exec(f.font);
    const size = m ? parseFloat(m[2]) * (f.scale > 1 ? 1 : 1) : 0;
    const fg = toRgb(f.color);
    const bg = f.under && f.under[3] > 200 ? { r: f.under[0], g: f.under[1], b: f.under[2], a: 1 } : bgOf(f.canvas);
    // canvas: the role from pf — in the new frame only pf('tick') gives a plain 12 px font in the paint family
    const tick = size === 12 && !(m && m[1]) && /^(?:normal |400 )?12px Pretendard/.test(f.font);
    return { text: f.text, size, tick, font: f.font, weight: m && m[1] ? 700 : 400, contrast: fg ? Math.round(ratio(fg, bg) * 100) / 100 : 0,
      bright: fg && levels['text-1'] && same(fg, levels['text-1']), name: f.color };
  });
  if (!canvas.length) for (const x of Object.values(window.__canvasText ?? {}).flat()) canvas.push(x);
  const firstHead = document.querySelector('[data-area="win-head"]');
  const frameCount = nodes.filter((x) => x.area === 'ribbon' || x.area === 'explorer-head' || x.area === 'status' || x.area === 'title').length
    + (firstHead ? nodes.filter((x) => x.area === 'win-head').length / Math.max(1, document.querySelectorAll('[data-area="win-head"]').length) : 0);
  const buttons = [...document.querySelectorAll('button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top < innerHeight; }).length;
  return { nodes, canvas, frameCount: Math.round(frameCount), buttons, fontPretendard: document.fonts.check('14px Pretendard'), dpr: devicePixelRatio, w: innerWidth, h: innerHeight };
}

function summary(m) {
  const all = m.nodes.filter((x) => !x.off);
  const n = all.length || 1;
  const sizes = [...all.map((x) => x.size), ...m.canvas.map((x) => x.size)];
  const share = (k) => Math.round((100 * all.filter((x) => x.level === k).length) / n);
  // (5단계 차례 5: a colour outside the theme's levels — rc8's hand-set ones — must still be read: at least 3:1)
  const need = { 'text-1': 7, 'text-2': 4.5, 'text-3': 4.5, other: 3 };
  const lowContrast = all.filter((x) => need[x.level] && x.contrast < need[x.level]);
  return {
    textNodes: all.length, canvasText: m.canvas.length,
    minPx: Math.min(...sizes), under12: sizes.filter((s) => s < 12).length,
    pct14up: Math.round((100 * all.filter((x) => x.size >= 14).length) / n),
    // review S3-9: the 70 % share is over text without the ticks (canvas text other than chart-tick counts); the ticks
    // are checked on their own — 12 px or more and never the brightest level
    pct14upNoTicks: (() => { const c = m.canvas.filter((x) => x.size > 12); // canvas ticks (12 px) are checked on their own (S3-9)
      return Math.round((100 * (all.filter((x) => x.size >= 14).length + c.filter((x) => x.size >= 14).length)) / Math.max(1, all.length + c.length)); })(),
    // the share over text that is not in the tick role at all (DOM ticks by declaration + canvas text at 12 px) — S3-9 read
    // for both; the strict number above stays
    pct14upNoTicksAll: (() => { const d = all.filter((x) => !x.tick), c = m.canvas.filter((x) => x.size > 12); return Math.round((100 * (d.filter((x) => x.size >= 14).length + c.filter((x) => x.size >= 14).length)) / Math.max(1, d.length + c.length)); })(),
    domTicks: all.filter((x) => x.tick).length,
    // review S3-38 — the gate: text under 14 px outside the closed role list = 0 (DOM by class · canvas by pf's role)
    outsideRole: all.filter((x) => x.size < 14 && !x.small).length + m.canvas.filter((x) => x.size < 14 && !x.tick).length,
    outsideRoleSample: [...all.filter((x) => x.size < 14 && !x.small).map((x) => `${x.text} ${x.size}px`),
      ...m.canvas.filter((x) => x.size < 14 && !x.tick).map((x) => `[canvas] ${x.text} ${x.font}`)].slice(0, 5),
    smallByRole: Object.fromEntries([...new Set(all.filter((x) => x.small).map((x) => x.small))].map((r) => [r, all.filter((x) => x.small === r).length])),
    ticks: { n: m.canvas.filter((x) => x.size <= 12).length, under12: m.canvas.filter((x) => x.size < 12).length, names: [...new Set(m.canvas.filter((x) => x.size <= 12).map((x) => x.name))] }, // 12 px canvas text and the names it uses (chart-tick = the third level, UI_01)
    boldUnder14: all.filter((x) => x.weight >= 600 && x.size < 14).length,
    levels: { t1: share('text-1'), t2: share('text-2'), t3: share('text-3'), other: share('other') },
    smallBright: all.filter((x) => x.size <= 12 && x.level === 'text-1').length,
    lowContrast: lowContrast.length, lowContrastSample: lowContrast.slice(0, 5).map((x) => `${x.text} ${x.level} ${x.contrast}`),
    minContrast: { t1: Math.min(...all.filter((x) => x.level === 'text-1').map((x) => x.contrast)), t2: Math.min(...all.filter((x) => x.level === 'text-2').map((x) => x.contrast)), t3: Math.min(...all.filter((x) => x.level === 'text-3').map((x) => x.contrast)) },
    canvasLowContrast: m.canvas.filter((x) => x.contrast != null && x.contrast < 4.5).length,
    canvasLowSample: m.canvas.filter((x) => x.contrast != null && x.contrast < 4.5).slice(0, 4).map((x) => `${x.text} ${x.size}px ${x.contrast}`),
    canvasBoldUnder14: m.canvas.filter((x) => x.weight >= 600 && x.size < 14).length,
    canvasSmallBright: m.canvas.filter((x) => x.bright && x.size <= 12).length,
    frameText: m.frameCount, buttons: m.buttons, pretendard: m.fontPretendard, fonts: [...new Set(all.map((x) => x.font))],
    other: all.filter((x) => x.level === 'other').slice(0, 6).map((x) => x.text),
  };
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const out = {};
  for (const s of shots) {
    const [name, w, h, query] = s.split(':');
    const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
    await ctx.addInitScript(captureCanvasText);
    const p = await ctx.newPage();
    await p.goto(`${base}${base.includes('?') ? '&' : '?'}${query}&measure=1`, { waitUntil: 'networkidle' });
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(400);
    if (SETUP) { await SETUP(p, new URLSearchParams(query)); await p.waitForTimeout(500); }
    await shot(p, { path: path.join(outDir, `${PREFIX}${name}.png`) });
    const m = await p.evaluate(measureInPage);
    out[name] = summary(m);
    console.log(name, JSON.stringify(out[name]));
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(outDir, `${PREFIX}measure.json`), JSON.stringify(out, null, 1));
})();
