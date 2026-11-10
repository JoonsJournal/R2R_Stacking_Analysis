// ④ Bar view layout at fixed viewports (fixture: scripts/e2e_fixture.py, stacker format, 120 layers):
// no page scroll, 3D stack ≥ 80 % of the panel height, 3D and profile layer heights aligned
// (front view: the blue k ring in the 3D image sits on the profiles' k line), FP labels from the
// stacker mapping, k from keys / number input, Z extremes.
import { expect, type Page, test } from '@playwright/test';

const UID = encodeURIComponent('E2E|P1|20261023T080000|Bar1|S1');

async function open(page: Page, layer = 60) {
  await page.goto(`/bar/u/${UID}?layer=${layer}`);
  await expect(page.getByTestId('bar-3d')).toHaveAttribute('data-y1', /\d/);
  await page.waitForTimeout(400);
}

const num = async (page: Page, testid: string, attr: string) => Number(await page.getByTestId(testid).getAttribute(attr));

/** y (px, page) of the k ring (K_COLOR #00A3FF) in the 3D panel image (overlays excluded). */
async function ringY(page: Page): Promise<number | null> {
  const box = (await page.getByTestId('bar-3d').boundingBox())!;
  const png = await page.screenshot({ clip: box });
  return page.evaluate(async ({ b64, w, h }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const sx = img.width / w, sy = img.height / h;
    const ys: number[] = [];
    const data = ctx.getImageData(0, 0, img.width, img.height).data;
    for (let x = Math.round(w * 0.2); x < w * 0.8; x += 2) {
      for (let y = Math.round(h * 0.05); y < h * 0.95; y++) {
        const o = (Math.round(y * sy) * img.width + Math.round(x * sx)) * 4;
        const [r, g, bl] = [data[o], data[o + 1], data[o + 2]];
        if (r < 120 && g > 140 && g < 215 && bl > 200 && bl - r > 110) ys.push(y);
      }
    }
    if (!ys.length) return null;
    ys.sort((a, b) => a - b);
    return ys[Math.floor(ys.length / 2)];
  }, { b64: png.toString('base64'), w: box.width, h: box.height }).then((y) => (y == null ? null : y + box.y));
}

for (const [w, h, sidebarScroll] of [[1920, 1080, false], [1440, 900, false], [1280, 800, true]] as const) {
  test.describe(`${w}×${h}`, () => {
    test.use({ viewport: { width: w, height: h } });

    test('fills the viewport without page scroll; 3D stack fills ≥ 80 % of the panel height', async ({ page }) => {
      await open(page);
      const doc = await page.evaluate(() => [document.documentElement.scrollHeight, window.innerHeight]);
      expect(doc[0]).toBeLessThanOrEqual(doc[1]);
      const side = await page.locator('.bar-side').evaluate((e) => [e.scrollHeight, e.clientHeight]);
      if (!sidebarScroll) expect(side[0]).toBeLessThanOrEqual(side[1] + 1); // everything visible at once
      for (const view of ['등각', '정면']) {
        await page.getByRole('group', { name: '시점' }).getByRole('button', { name: view }).click();
        await page.waitForTimeout(300);
        const panel = (await page.getByTestId('bar-3d').boundingBox())!;
        const fill = ((await num(page, 'bar-3d', 'data-box-bottom')) - (await num(page, 'bar-3d', 'data-box-top'))) / panel.height;
        expect(fill, `${view} fill`).toBeGreaterThanOrEqual(0.8);
      }
    });

    test('front view: the 3D k ring and the profile k line are at the same height', async ({ page }) => {
      await open(page, 60);
      await page.getByRole('group', { name: '시점' }).getByRole('button', { name: '정면' }).click();
      await page.waitForTimeout(400);
      const prof = (await page.getByTestId('layer-profiles').boundingBox())!;
      const lineY = prof.y + (await num(page, 'layer-profiles', 'data-k-y'));
      const ring = await ringY(page);
      expect(ring).not.toBeNull();
      expect(Math.abs(ring! - lineY), `ring ${ring} vs line ${lineY}`).toBeLessThanOrEqual(3);
    });
  });
}

test.describe('interaction', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('FP labels follow the stacker mapping; empty detail without a layer', async ({ page }) => {
    await open(page, 60);
    const labels = await page.getByTestId('layer-detail').getByTestId('fp-label').allTextContents();
    expect(labels.map((t) => t.split(' ').slice(0, 2).join(' '))).toEqual(['FP1 TL', 'FP3 TR', 'FP4 BR', 'FP2 BL']);
    await page.getByTitle(/선택 해제/).click();
    await expect(page.getByTestId('layer-detail').getByTestId('fp-point')).toHaveCount(0);
    await expect(page.getByTestId('layer-detail')).toContainText('층을 선택하세요');
    expect(new URL(page.url()).searchParams.get('layer')).toBeNull();
  });

  test('k from keys, number input and slider moves detail, profile line and URL together', async ({ page }) => {
    await open(page, 60);
    const ky = () => num(page, 'layer-profiles', 'data-k-y');
    const y60 = await ky();
    await page.keyboard.press('ArrowUp');
    await expect(page.getByTestId('layer-detail')).toContainText('층 61 상세');
    await page.keyboard.press('Shift+ArrowUp');
    await expect(page.getByTestId('layer-detail')).toContainText('층 71 상세');
    expect(await ky()).toBeLessThan(y60); // higher layer = higher on screen
    await page.getByLabel('층 번호 (Enter)').fill('30');
    await page.getByLabel('층 번호 (Enter)').press('Enter');
    await expect(page.getByTestId('layer-detail')).toContainText('층 30 상세');
    expect(new URL(page.url()).searchParams.get('layer')).toBe('30');
    await page.getByLabel('층 k 슬라이더').fill('99'); // index → layer 100
    await expect(page.getByTestId('layer-detail')).toContainText('층 100 상세');
  });

  test('Z ×0.1 and ×20 render without errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await open(page);
    for (const z of ['0.1', '20']) {
      await page.locator('#zs').fill(z);
      await page.locator('#zs').press('Enter');
      await expect(page.getByTestId('scale-badge')).toContainText(`Z ×${z}`);
      await page.waitForTimeout(300);
      expect(Number.isFinite(await num(page, 'bar-3d', 'data-y1'))).toBe(true);
    }
    expect(errors).toEqual([]);
  });
});

test.describe('XY fit and perspective', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('[XY 맞춤] fits once, keeps the scale across bars, [×200 기본값으로] restores', async ({ page }) => {
    await open(page, 60);
    await page.getByRole('button', { name: 'XY 맞춤' }).click();
    const badge = page.getByTestId('scale-badge');
    await expect(badge).toContainText('(Bar1 기준 맞춤)');
    const fitted = (await badge.textContent())!.match(/XY ×([\d.]+)/)![1];
    await page.waitForTimeout(400);
    const panel = (await page.getByTestId('bar-3d').boundingBox())!;
    const fill = ((await num(page, 'bar-3d', 'data-box-bottom')) - (await num(page, 'bar-3d', 'data-box-top'))) / panel.height;
    expect(fill).toBeGreaterThanOrEqual(0.8);
    // next bar (in-app bar selector): same scale, same reference label
    await page.locator('#bar').selectOption('E2E|P1|20261023T081200|Bar2|S1');
    await expect(page.getByTestId('layer-detail')).toBeVisible();
    await expect(page.locator('.bar-head .panel-title')).toHaveText('Bar2');
    await expect(badge).toContainText(`XY ×${fitted} (Bar1 기준 맞춤)`);
    await page.getByRole('button', { name: '×200 기본값으로' }).click();
    await expect(badge).toHaveText(/^XY ×200 · Z ×1$/);
    // manual change drops the "(맞춤)" note (typed after the fit has reached the number box)
    await page.getByRole('button', { name: 'XY 맞춤' }).click();
    await expect(badge).toContainText('기준 맞춤');
    await expect(page.locator('#xy')).not.toHaveValue('200');
    await page.locator('#xy').fill('150');
    await page.locator('#xy').press('Enter');
    await expect(badge).toHaveText(/^XY ×150 · Z ×1$/);
  });

  test('[원근] only in the iso view; front stays orthographic', async ({ page }) => {
    await open(page, 60);
    await page.getByTestId('display-menu').click(); // 원근 lives in [3D 표시 ▾] (D2 2.9)
    const box = page.getByRole('checkbox', { name: '원근' });
    const views = page.getByRole('group', { name: '시점' });
    await expect(box).toBeEnabled(); // iso is the default view
    await box.check();
    await expect(page.getByTestId('bar-canvas')).toHaveAttribute('data-projection', 'perspective');
    await views.getByRole('button', { name: '정면' }).click(); // a click outside closes the popover
    await page.getByTestId('display-menu').click();
    await expect(box).toBeDisabled();
    await expect(page.getByTestId('bar-canvas')).toHaveAttribute('data-projection', 'orthographic');
    await views.getByRole('button', { name: '등각' }).click();
    await expect(page.getByTestId('bar-canvas')).toHaveAttribute('data-projection', 'perspective');
  });
});

test.describe('section buttons', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('order [전체 표시+강조 | 단면 | 범위], default 전체 표시+강조 only without a choice in the URL or this browser', async ({ page }) => {
    await open(page, 60);
    const g = page.getByRole('group', { name: '3D 표시' });
    await expect(g.getByRole('button')).toHaveText(['전체 표시+강조', '단면', '범위']);
    await expect(g.getByRole('button', { name: '전체 표시+강조' })).toHaveClass(/on/);
    await g.getByRole('button', { name: '단면' }).click();
    await expect(page).toHaveURL(/section=section/); // in the URL like every analysis setting (#16)
    await page.reload();
    await expect(page.getByRole('group', { name: '3D 표시' }).getByRole('button', { name: '단면' })).toHaveClass(/on/); // kept
    await page.goto(page.url().replace(/([?&])section=section&?/, '$1'));
    await expect(page.getByRole('group', { name: '3D 표시' }).getByRole('button', { name: '단면' })).toHaveClass(/on/); // this browser
    await page.evaluate(() => localStorage.removeItem('r2r.ui.section'));
    await page.goto(page.url().replace(/([?&])section=section&?/, '$1'));
    await expect(page.getByRole('group', { name: '3D 표시' }).getByRole('button', { name: '전체 표시+강조' })).toHaveClass(/on/);
  });
});

test.describe('graphics', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('a hardware renderer: no banner, 고화질 by default', async ({ page }) => {
    await open(page, 60);
    const name = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return ext ? String(gl!.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    });
    test.skip(/swiftshader|software|basic render driver|llvmpipe/i.test(name), `this machine renders in software (${name})`);
    await expect(page.getByTestId('gfx-banner')).toHaveCount(0);
    await expect(page.getByTestId('bar-canvas')).toHaveAttribute('data-gfx', 'hq');
  });
});
