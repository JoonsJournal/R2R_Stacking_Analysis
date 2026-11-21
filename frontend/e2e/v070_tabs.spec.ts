// v0.7.0 G4 (docs/v070/V070_06 2 · 3 · 4장): document tabs (a tab = an address) and ③'s window layouts with the window in use.
import { expect, test, type Page } from '@playwright/test';
import { settled, watch } from './util';

const lay = (page: Page, id: string) => page.locator(`.ns-dtabs [data-cmd="${id}"]`);

test('a screen\'s address lands in its tab; a tab goes back to its address; × · middle click close; kept on reload', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/equipment?shell=new');
  await settled(page);
  await page.goto('/roll/E2E?tab=trend');
  await settled(page);
  await page.goto('/bar/E2E/2');
  await settled(page);
  await expect(page.locator('.ns-dtabs .dt .tl')).toHaveText(['타임라인 · 설비 전체', '롤 경향 · E2E', '3D 보기 · E2E · Bar 2']);
  await page.locator('.ns-dtabs .dt').nth(1).click();
  await expect(page).toHaveURL(/\/roll\/E2E\?.*tab=trend/);
  await expect(page.locator('.ns-dtabs .dt.on .tl')).toHaveText('롤 경향 · E2E');
  await page.reload();
  await settled(page);
  await expect(page.locator('.ns-dtabs .dt')).toHaveCount(3);
  await page.locator('.ns-dtabs .dt.on [data-testid="doc-tab-close"]').click();
  await expect(page).toHaveURL(/\/bar\/E2E\/2/);
  await page.locator('.ns-dtabs .dt').nth(0).click({ button: 'middle' });
  await expect(page.locator('.ns-dtabs .dt .tl')).toHaveText(['3D 보기 · E2E · Bar 2']);
  await expect(page.locator('[data-testid="doc-tab-close"]')).toHaveCount(0); // the last tab stays
  expect(problems).toEqual([]);
});

test('[+] copies the tab: the copy changes, the first keeps its address', async ({ page }) => {
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  await page.getByTestId('doc-tab-add').click();
  await page.locator('.ns-ribbon [data-cmd="roll.datum"]').click();
  await settled(page);
  await expect(page.locator('.ns-dtabs .dt .tl')).toHaveText(['FP 연속 차트 · E2E', 'Datum 추세 · E2E']);
  await page.locator('.ns-dtabs .dt').nth(0).click();
  await settled(page);
  await expect(page.getByTestId('tab-fprun')).toHaveAttribute('aria-selected', 'true');
});

test('③ window layouts: 하나 · 좌우 · 위아래 · 2 × 2 · 1 + 3 · 배열 맞춤; one window in use with the chips', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  for (const [id, n, l] of [['win.lr', 2, 'lr'], ['win.tb', 2, 'tb'], ['win.g22', 4, 'g22'], ['win.l13', 4, 'l13']] as const) {
    await lay(page, id).click();
    await expect(page.getByTestId('side-stack')).toHaveAttribute('data-layout', l);
    await expect(page.locator('[data-testid="side-stack"] .side-pane')).toHaveCount(n);
    await expect(lay(page, id)).toHaveAttribute('aria-pressed', 'true');
  }
  await expect(page.locator('.ns-win.on')).toHaveCount(1);
  await page.locator('[data-testid="side-pane-datum"] .win-h b').click();
  await expect(page.locator('.ns-win.on')).toHaveCount(1);
  await expect(page.getByTestId('side-pane-datum')).toHaveClass(/\bon\b/);
  await expect(page.getByTestId('win-chips-datum')).toContainText('E2E');
  await page.locator('[data-testid^="side-close-"]').last().click();
  await lay(page, 'win.fit').click();
  await expect(page.getByTestId('side-stack')).toHaveAttribute('data-layout', 'l13');
  await page.reload();
  await settled(page);
  await expect(page.getByTestId('side-stack')).toHaveAttribute('data-layout', 'l13');
  await lay(page, 'win.one').click();
  await expect(page.getByTestId('side-stack')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('from another screen 보기 › 창 opens ③ in that layout; the old frame keeps the rc6 vertical stack', async ({ page }) => {
  await page.goto('/equipment?shell=new');
  await settled(page);
  await page.getByRole('navigation', { name: '리본 탭' }).getByRole('tab', { name: '보기' }).click();
  await page.locator('.ns-ribbon [data-cmd="win.g22"]').click();
  await expect(page).toHaveURL(/\/roll\/E2E/);
  await expect(page.getByTestId('side-stack')).toHaveAttribute('data-layout', 'g22');
  await page.getByTestId('shell-to-old').click();
  await expect(page.getByTestId('side-stack')).not.toHaveAttribute('data-layout', /.*/);
  await expect(page.getByTestId('side-stack')).toHaveClass('side-stack');
});
