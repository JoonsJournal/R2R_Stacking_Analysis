// RC7 0-4: the operation matrix (docs/RC7_MATRIX.md 1, RC7_PLAN 3.1) as one test per cell — every 2D chart × every operation,
// judged by what changed (address · selection · zoom · menu · page scroll · the chart's pixels). A cell still "안 됨" before its
// bundle is test.fixme (listed in TODO); the bundle that makes it work removes it from TODO. Fixture: scripts/e2e_fixture.py.
import crypto from 'node:crypto';
import { expect, type Locator, type Page, test } from '@playwright/test';

const ZOOM_KEY = process.platform === 'darwin' ? 'Meta' : 'Control';
const UID = encodeURIComponent('E2E|P1|20261023T080000|Bar1|S1');
interface Chart { url: string; el: string; panel: string; vertical: boolean; pre?: (p: Page) => Promise<void> }
const CHARTS: Record<string, Chart> = {
  fprun: { url: '/roll/E2E?tab=fprun', el: '[data-testid="fprun-chart"] canvas', panel: '[data-testid="roll-lower"]', vertical: false },
  trend: { url: '/roll/E2E?tab=trend', el: '[data-testid="rt-rows"] canvas, [data-testid="rt-rows"] svg', panel: '[data-testid="roll-lower"]', vertical: false },
  datum: { url: '/roll/E2E?tab=datum', el: '[data-testid="datum-rows"] canvas, [data-testid="datum-rows"] svg', panel: '[data-testid="roll-lower"]', vertical: false },
  layers: { url: '/roll/E2E?tab=layers', el: '[data-testid="layer-heatmaps"] canvas[style*="touch-action: none"]', panel: '[data-testid="roll-lower"]', vertical: false },
  chain: { url: '/roll/E2E?tab=chain', el: '[data-testid="chain-svg"]', panel: '[data-testid="roll-lower"]', vertical: false },
  layercomp: { url: `/bar/u/${UID}`, el: '[data-testid="layer-profiles"] canvas', panel: '[data-testid="layer-profiles"]', vertical: true,
    pre: async (p) => { const t = p.getByTestId('prof-tab-layer'); if (await t.count()) await t.click(); } },
};
// the cells not working yet (RC7_MATRIX.md 1, measured 11/19 before bundle 3) — each bundle removes the ones it makes work
const MENU_FIT = ['shiftwheel', 'menuIn', 'menuOut', 'menuNone', 'esc', 'fitbtn', 'buttons'];
export const TODO = new Set<string>([
  ...MENU_FIT.map((o) => `trend.${o}`),
  ...['drag', ...MENU_FIT].map((o) => `datum.${o}`),
  ...['drag', ...MENU_FIT].map((o) => `layers.${o}`), // (11/20 01:45: measured again on the heatmap itself — 11/19 had measured its bar head strip)
  ...['drag', ...MENU_FIT].map((o) => `chain.${o}`),
  ...['drag', 'shiftdrag', 'ctrlwheel', ...MENU_FIT].map((o) => `layercomp.${o}`),
]);

async function open(p: Page, c: Chart) {
  await p.goto(c.url);
  if (c.pre) await c.pre(p);
  const el = p.locator(c.el).first();
  await expect(el).toBeVisible();
  await el.scrollIntoViewIfNeeded();
  await p.waitForTimeout(400);
  return el;
}
async function snap(p: Page, el: Locator) {
  const s = await p.evaluate(() => ({ url: location.pathname + location.search, y: Math.round(scrollY),
    sels: [...document.querySelectorAll('[data-sel]')].map((e) => e.getAttribute('data-sel')).join('|'),
    zooms: [...document.querySelectorAll('[data-zoom],[data-span],[data-window]')].map((e) => `${e.getAttribute('data-zoom') ?? ''}${e.getAttribute('data-span') ?? ''}${e.getAttribute('data-window') ?? ''}`).join('|'),
    vals: [...document.querySelectorAll('[data-value-min]')].map((e) => `${e.getAttribute('data-value-min')}${e.getAttribute('data-value-max')}`).join('|'),
    menu: document.querySelectorAll('[data-testid="ctx-menu"]').length, menuKind: document.querySelector('[data-testid="ctx-menu"]')?.getAttribute('data-kind') ?? '',
    chips: [...document.querySelectorAll('[data-testid$="-sel"],[data-testid="fprun-point"],[data-testid$="-focus"],[data-testid$="-span"]')].filter((e) => (e as HTMLElement).offsetParent).map((e) => e.textContent?.slice(0, 40)).join('|') }));
  return { ...s, pix: crypto.createHash('md5').update(await el.screenshot()).digest('hex') };
}
const spanLike = (s: { sels: string; chips: string }) => /\d+-\d+|~|구간|선택/.test(s.sels + s.chips);
async function drag(p: Page, el: Locator, c: Chart, a: number, z: number, mods: string[] = []) {
  const bb = (await el.boundingBox())!;
  const at = (f: number): [number, number] => (c.vertical ? [bb.x + bb.width * 0.5, bb.y + bb.height * f] : [bb.x + bb.width * f, bb.y + Math.min(40, bb.height / 2)]);
  for (const m of mods) await p.keyboard.down(m);
  await p.mouse.move(...at(a)); await p.mouse.down(); await p.mouse.move(...at(z), { steps: 8 }); await p.mouse.up();
  for (const m of mods) await p.keyboard.up(m);
  await p.waitForTimeout(500);
}
async function wheel(p: Page, el: Locator, mod: string | null, dy: number) {
  const bb = (await el.boundingBox())!;
  await p.mouse.move(bb.x + bb.width * 0.5, bb.y + Math.min(bb.height / 2, 60));
  if (mod) await p.keyboard.down(mod);
  await p.mouse.wheel(0, dy);
  if (mod) await p.keyboard.up(mod);
  await p.waitForTimeout(600);
}
const OPS: Record<string, (p: Page, el: Locator, c: Chart) => Promise<boolean>> = {
  click: async (p, el) => { const s0 = await snap(p, el); const bb = (await el.boundingBox())!; await p.mouse.click(bb.x + bb.width * 0.42, bb.y + Math.min(40, bb.height / 2)); await p.waitForTimeout(500); const s = await snap(p, el); return s.sels !== s0.sels || s.chips !== s0.chips || s.url !== s0.url; },
  drag: async (p, el, c) => { const s0 = await snap(p, el); await drag(p, el, c, 0.3, 0.5); const s = await snap(p, el); return spanLike(s) && (s.sels !== s0.sels || s.chips !== s0.chips); },
  shiftdrag: async (p, el, c) => { await wheel(p, el, ZOOM_KEY, -400); const s0 = await snap(p, el); await drag(p, el, c, 0.6, 0.35, ['Shift']); const s = await snap(p, el); return s.zooms !== s0.zooms || (s.pix !== s0.pix && s.sels === s0.sels && s.chips === s0.chips); },
  ctrlwheel: async (p, el) => { const s0 = await snap(p, el); await wheel(p, el, ZOOM_KEY, -400); const s = await snap(p, el); return s.zooms !== s0.zooms || (s.pix !== s0.pix && s.y === s0.y); },
  shiftwheel: async (p, el) => { const s0 = await snap(p, el); await wheel(p, el, 'Shift', -300); const s = await snap(p, el); return (s.vals !== s0.vals || s.pix !== s0.pix) && s.zooms === s0.zooms && s.y === s0.y; },
  menuIn: async (p, el, c) => { await drag(p, el, c, 0.3, 0.5); const bb = (await el.boundingBox())!; await p.mouse.click(...(c.vertical ? [bb.x + bb.width * 0.5, bb.y + bb.height * 0.4] : [bb.x + bb.width * 0.4, bb.y + Math.min(40, bb.height / 2)]) as [number, number], { button: 'right' }); await p.waitForTimeout(400); const s = await snap(p, el); return !!s.menu && /span/.test(s.menuKind); },
  menuOut: async (p, el, c) => { await drag(p, el, c, 0.3, 0.5); const s1 = await snap(p, el); const bb = (await el.boundingBox())!; await p.mouse.click(...(c.vertical ? [bb.x + bb.width * 0.5, bb.y + bb.height * 0.85] : [bb.x + bb.width * 0.85, bb.y + Math.min(40, bb.height / 2)]) as [number, number], { button: 'right' }); await p.waitForTimeout(400); const s = await snap(p, el); return !s.menu && spanLike(s1) && (s.sels !== s1.sels || s.chips !== s1.chips); },
  menuNone: async (p, el) => { const bb = (await el.boundingBox())!; await p.mouse.click(bb.x + bb.width * 0.4, bb.y + Math.min(40, bb.height / 2), { button: 'right' }); await p.waitForTimeout(400); return !!(await snap(p, el)).menu; },
  esc: async (p, el, c) => { await drag(p, el, c, 0.3, 0.5); const s1 = await snap(p, el); await p.keyboard.press('Escape'); await p.waitForTimeout(300); const s = await snap(p, el); return spanLike(s1) && (s.sels !== s1.sels || s.chips !== s1.chips); },
  fitbtn: async (p, el, c) => (await p.locator(c.panel).getByRole('button', { name: /값 맞춤|색 맞춤/ }).count()) > 0,
  buttons: async (p, el, c) => (await p.locator(c.panel).getByRole('button', { name: /^(선택|이동|확대·축소)$/ }).count()) >= 3,
};

for (const [cn, c] of Object.entries(CHARTS)) {
  for (const [on, fn] of Object.entries(OPS)) {
    const t = TODO.has(`${cn}.${on}`) ? test.fixme : test;
    t(`RC7 대조표 ${cn} · ${on}`, async ({ page }) => {
      const el = await open(page, c);
      expect(await fn(page, el, c), `${cn} · ${on}`).toBe(true);
    });
  }
}
