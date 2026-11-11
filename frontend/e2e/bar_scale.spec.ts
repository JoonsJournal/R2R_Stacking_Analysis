// ④ 3D scale (PLAN I4 · I5 · I8): the 3D is the display design square + deviation × magnification in every
// coordinate mode (no camera offsets), ×1 is a straight square column, the ruler is a real µm length at the
// magnification, and the floor direction marks sit outside the stack with a screen-fixed head, turning into
// ⊙ / ⊗ when an axis looks end-on.
import { expect, type Page, test } from '@playwright/test';

const BAR = '/bar/u/E2E|P1|20261023T080000|Bar1|S1';

async function box(page: Page) {
  await page.waitForTimeout(450); // fit + damping settle
  const el = page.getByTestId('bar-3d');
  const n = async (a: string) => Number(await el.getAttribute(a));
  return { l: await n('data-box-left'), r: await n('data-box-right'), t: await n('data-box-top'), b: await n('data-box-bottom') };
}

test('×1 in the top view: the outline is the square, in the relative and the actual coordinate mode alike', async ({ page }) => {
  for (const coord of ['rel', 'abs']) {
    await page.goto(`${BAR}?view=top&xy=1&layer=60${coord === 'abs' ? '&coord=abs' : ''}`);
    await expect(page.getByTestId('scale-badge')).toContainText('편차 확대 ×1');
    const b = await box(page);
    const w = b.r - b.l, h = b.b - b.t;
    expect(Math.abs(w - h) / w, coord).toBeLessThan(0.03);
  }
  await expect(page.getByTestId('abs-badge')).toHaveText('3D 는 설계 사각형 + 편차 (실제 좌표는 표)');
});

test('ruler: a 1·2·5 µm length drawn at the magnification', async ({ page }) => {
  for (const xy of [1, 37, 500]) {
    await page.goto(`${BAR}?xy=${xy}&layer=60`);
    const r = page.getByTestId('ruler');
    await expect(r).toBeVisible();
    const um = Number(await r.getAttribute('data-um'));
    const lenMm = Number(await r.getAttribute('data-len-mm'));
    expect(lenMm * 1000).toBeCloseTo(um * xy, 0);
    expect(String(um)).toMatch(/^(1|2|5)0*$|^0\.0*(1|2|5)$/);
    await expect(r).toHaveText(/µm|mm/);
  }
});

test('floor direction marks: outside the stack, an 8 px head at every zoom, ⊙ / ⊗ end-on, [자동 | 항상 | 끔]', async ({ page }) => {
  for (const view of ['front', 'side', 'iso']) {
    for (const xy of [1, 60, 500]) {
      await page.goto(`${BAR}?view=${view}&xy=${xy}&layer=60`);
      const b = await box(page);
      const a = await page.evaluate(() => (window as unknown as { __r2rAxes: Record<string, [number, number]> }).__r2rAxes);
      const inside = (p: [number, number]) => p[0] > b.l + 1 && p[0] < b.r - 1 && p[1] > b.t + 1 && p[1] < b.b - 1;
      // front / side: the projected stack is its bounding box; iso's box also holds empty corners (not a test there)
      if (view !== 'iso') expect(inside(a.o), `${view} ×${xy}: origin outside the stack`).toBe(false);
      else expect(a.o[1], `iso ×${xy}: origin below the stack's middle`).toBeGreaterThan((b.t + b.b) / 2);
      for (const ax of ['md', 'cd']) {
        const label = page.getByTestId(`axis-${ax}`);
        const text = (await label.textContent())!;
        const head = page.getByTestId(`axis-${ax}-head`);
        if (/[⊙⊗]/.test(text)) {
          await expect(head).toBeHidden();
          continue;
        }
        // the head is 8 px whatever the zoom (rotated: its box is at most 8·√2)
        expect(await head.evaluate((e) => (e as HTMLElement).offsetWidth), `${view} ×${xy} ${ax} head`).toBe(8);
        expect((await head.boundingBox())!.width).toBeLessThanOrEqual(8 * Math.SQRT2 + 0.5);
      }
    }
  }
  // front: CD runs along the line of sight → a symbol; side: MD
  await page.goto(`${BAR}?view=front&layer=60`);
  await page.waitForTimeout(400);
  await expect(page.getByTestId('axis-cd')).toHaveText(/^[⊙⊗] CD$/);
  await expect(page.getByTestId('axis-md')).toHaveText('MD');
  await page.getByTestId('display-menu').click();
  const seg = page.getByTestId('axes-mode');
  await seg.getByRole('button', { name: '항상' }).click();
  await page.waitForTimeout(200);
  await expect(page.getByTestId('axis-cd')).toHaveText('CD');
  await seg.getByRole('button', { name: '끔' }).click();
  await expect(page.getByTestId('axis-md')).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('bar-3d')).toBeVisible();
  await expect(page.getByTestId('axis-md')).toHaveCount(0); // this browser keeps it
  await page.getByTestId('display-menu').click();
  await page.getByTestId('axes-mode').getByRole('button', { name: '자동' }).click();
  await expect(page.getByTestId('axis-md')).toHaveCount(1);
});

test('size chip: µm only without a configured size', async ({ page }) => {
  await page.goto(`${BAR}?layer=60`);
  await expect(page.getByTestId('size-chip')).toHaveText('규격 미지정 — µm 만 표시');
});
