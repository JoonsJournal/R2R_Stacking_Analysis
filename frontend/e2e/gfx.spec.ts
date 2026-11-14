// ④ 3D on a software renderer (Chrome with SwiftShader = Edge with graphics acceleration off, D1 §16):
// the banner above the 3D, the light mode chosen by itself, the [고화질 | 경량] toggle kept in this
// browser, the renderer name in ① next to the server information.
import { expect, test } from '@playwright/test';

test.use({ launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });

const BAR = '/bar/u/E2E|P1|20261023T080000|Bar1|S1?layer=60';

test('software renderer: banner, automatic light mode, the toggle is kept; ① names the renderer', async ({ page }) => {
  await page.goto(BAR);
  await expect(page.getByTestId('gfx-banner')).toHaveText("그래픽 가속이 꺼져 있어 3D 가 느릴 수 있습니다 — 브라우저 설정에서 '가능한 경우 그래픽 가속 사용'을 켜거나 Chrome 을 사용하세요");
  await expect(page.getByTestId('bar-canvas')).toHaveAttribute('data-gfx', 'lite');
  await expect(page.getByTestId('gfx-auto')).toHaveText('경량 (자동)');
  await page.getByTestId('display-menu').click(); // 화질 lives in [3D 표시 ▾] (D2 2.9)
  const g = page.getByRole('group', { name: '3D 화질' });
  await expect(g.getByRole('button')).toHaveText(['고화질', '경량']);
  await g.getByRole('button', { name: '고화질' }).click();
  await expect(page.getByTestId('bar-canvas')).toHaveAttribute('data-gfx', 'hq');
  await page.reload();
  await expect(page.getByTestId('bar-canvas')).toHaveAttribute('data-gfx', 'hq'); // this browser keeps it
  await expect(page.getByTestId('gfx-banner')).toBeVisible(); // the warning stays (the renderer has not changed)
  await page.goto('/data');
  await expect(page.getByTestId('gl-renderer')).toContainText(/3D 렌더러 .*SwiftShader.*그래픽 가속 꺼짐/);
});
