// v0.7.0 G2 (docs/v070/V070_04): the title bar and the ribbon of the new frame. Every enabled button does its work, every
// disabled one says why, the roll chart buttons and the roll view's own tabs are the same command (?tab=).
import { expect, test, type Page } from '@playwright/test';
import { settled, watch } from './util';

// (S8-1 rc8: the cause analysis · diagnosis one pages are on by default — this spec reads the old body: both off in its pages)
test.beforeEach(async ({ page }) => { await page.addInitScript(() => { for (const k of ['cause', 'diag']) { try { localStorage.setItem(`anda.baro.cardPlate.${k}`, '0'); } catch { /* */ } } }); }); // onePagesOff

const ribbon = (page: Page) => page.getByRole('navigation', { name: '리본 탭' });
const btn = (page: Page, id: string) => page.locator(`.ns-ribbon [data-cmd="${id}"]`).first();

test('title bar and the ten ribbon tabs in order; 모니터링 is off and says why', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/equipment?shell=new');
  await settled(page);
  await expect(page.locator('.ns-title')).toHaveCSS('height', '40px');
  await expect(page.getByTestId('dev-version')).toContainText('개발 버전');
  await expect(page.locator('.ns-find input')).toBeEnabled(); // (J3: the search box works — v070_search)
  const names = await ribbon(page).getByRole('tab').allInnerTexts();
  expect(names.map((n) => n.replace('준비 중', '').trim())).toEqual(['파일', '홈', '설비 분석', '롤 분석', 'Bar 분석', '원인 분석', '모니터링', '도구', '보기', '도움말']);
  const mon = ribbon(page).getByRole('tab', { name: /모니터링/ });
  await expect(mon).toHaveAttribute('aria-disabled', 'true');
  await expect(mon).toHaveAttribute('title', /다음 판에서/);
  await mon.click({ force: true }); // (aria-disabled: a viewer can still press it — nothing happens)
  await expect(ribbon(page).getByRole('tab', { selected: true })).toHaveText(/설비 분석/); // the screen's tab stays
  expect(problems).toEqual([]);
});

test('every enabled ribbon button does something, every disabled one has a reason', async ({ page }) => {
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  const tabs = ribbon(page).getByRole('tab');
  const n = await tabs.count();
  for (let i = 0; i < n; i++) {
    const t = tabs.nth(i);
    if (await t.getAttribute('aria-disabled')) continue;
    await t.click();
    const bs = page.locator('.ns-ribbon .rbn [data-cmd]');
    for (let j = 0; j < await bs.count(); j++) {
      const b = bs.nth(j);
      const title = (await b.getAttribute('title')) ?? '';
      if (await b.getAttribute('aria-disabled')) expect(title, await b.getAttribute('data-cmd') ?? '').toMatch(/— .+/);
    }
  }
});

test('roll chart buttons = the roll view tabs (?tab=); from ② they open ③ on that tab', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  await btn(page, 'roll.trend').click();
  await expect(page).toHaveURL(/[?&]tab=trend/);
  await expect(btn(page, 'roll.trend')).toHaveClass(/\bon\b/);
  await expect(btn(page, 'roll.fprun')).not.toHaveClass(/\bon\b/);
  await btn(page, 'roll.datum').click();
  await expect(page).toHaveURL(/[?&]tab=datum/);
  await expect(btn(page, 'roll.datum')).toHaveClass(/\bon\b/);
  await page.goto('/roll/E2E?shell=old&tab=chain'); // the screen's own tab (old frame): the new frame's ribbon follows the address
  await settled(page);
  await page.goto('/roll/E2E?shell=new&tab=chain');
  await settled(page);
  await expect(btn(page, 'roll.chain')).toHaveClass(/\bon\b/);
  await page.goto('/equipment');
  await settled(page);
  await ribbon(page).getByRole('tab', { name: '롤 분석' }).click();
  await expect(page).toHaveURL(/\/equipment/); // a ribbon tab never moves the screen
  await btn(page, 'roll.layers').click();
  await expect(page).toHaveURL(/\/roll\/E2E.*tab=layers/);
  expect(problems).toEqual([]);
});

test('the ribbon folds to the tab row and stays folded after a reload', async ({ page }) => {
  await page.goto('/equipment?shell=new');
  await settled(page);
  await expect(page.locator('.ns-ribbon .rbn')).toBeVisible();
  await page.getByTestId('ribbon-fold').click();
  await expect(page.locator('.ns-ribbon .rbn')).toHaveCount(0);
  await page.reload();
  await settled(page);
  await expect(page.locator('.ns-ribbon .rbn')).toHaveCount(0);
  await ribbon(page).getByRole('tab', { name: '홈' }).dblclick();
  await expect(page.locator('.ns-ribbon .rbn')).toBeVisible();
});

test('help · settings panels open from the title bar and close with Esc', async ({ page }) => {
  await page.goto('/equipment?shell=new');
  await settled(page);
  await page.getByTestId('tb-help').click();
  await expect(page.getByTestId('ns-panel')).toBeVisible();
  await expect(page.getByTestId('about-version')).not.toHaveText('…');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('ns-panel')).toHaveCount(0);
  await page.getByTestId('tb-settings').click();
  await expect(page.getByRole('dialog', { name: '설정' })).toBeVisible();
});

test('same command as the in-screen control: value kind, 층, 진단, 나란히, 애니메이션 (one window)', async ({ page, context }) => {
  const problems = watch(page);
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  await page.getByTestId('fprun-tools').click({ position: { x: 2, y: 2 } }); // the chart the ribbon talks to
  await btn(page, 'chart.value.rel').click();
  await expect(page.getByTestId('fprun-value')).toHaveAttribute('data-value', 'rel');
  await expect(btn(page, 'chart.value.rel')).toHaveClass(/\bon\b/);
  await btn(page, 'chart.value.actual').click(); // (J2: the chart's own 값 종류 is folded in the new frame — the ribbon's)
  await expect(btn(page, 'chart.value.actual')).toHaveClass(/\bon\b/);
  await btn(page, 'chart.parity.odd').click();
  await expect(page.getByTestId('fprun-parity')).toHaveAttribute('data-parity', 'odd');
  await btn(page, 'chart.parity.all').click();
  await btn(page, 'roll.diag').click();
  await expect(page.getByTestId('diag-panel')).toBeVisible();
  await expect(btn(page, 'roll.diag')).toHaveClass(/\bon\b/);
  await btn(page, 'roll.diag').click();
  await expect(page.getByTestId('diag-panel')).toHaveCount(0);
  await btn(page, 'roll.side').click(); // (B-20: the folded 나란히 menu — the ribbon sets two windows side by side)
  await expect(page.locator('[data-testid="side-stack"] .ns-win, [data-testid="side-stack"] > *')).not.toHaveCount(1);
  await expect(btn(page, 'roll.side')).toHaveClass(/\bon\b/);
  const before = context.pages().length;
  const [pop] = await Promise.all([context.waitForEvent('page'), btn(page, 'roll.anim').click()]);
  await pop.waitForLoadState();
  expect(new URL(pop.url()).pathname).toBe('/roll-anim');
  await page.waitForTimeout(500);
  expect(context.pages().length).toBe(before + 1);
  expect(problems).toEqual([]);
});

test('from another screen a screen command opens its screen first and runs once there (도구 › 조정 요약)', async ({ page }) => {
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  await ribbon(page).getByRole('tab', { name: '도구' }).click();
  await btn(page, 'tool.tune').click();
  await expect(page).toHaveURL(/\/data/);
  await expect(page.getByTestId('rolltrend-summary')).toHaveAttribute('open', '');
});

test('② 품질 보고서 from the ribbon = the screen\'s xlsx button (the same job)', async ({ page }) => {
  await page.goto('/equipment?shell=new');
  await settled(page);
  const dl = page.waitForEvent('download', { timeout: 30_000 });
  await btn(page, 'eq.report').click();
  expect((await dl).suggestedFilename()).toMatch(/quality.*\.xlsx$/);
  await btn(page, 'eq.compare').click();
  await expect(page).toHaveURL(/view=compare/);
  await expect(btn(page, 'eq.compare')).toHaveClass(/\bon\b/);
  await btn(page, 'eq.timeline').click();
  await expect(page).not.toHaveURL(/view=compare/);
});

test('Bar · 원인 buttons: 3D (profiles folded), 요인 폭포, cause tabs and the copy text', async ({ page, context }) => {
  const problems = watch(page);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  await btn(page, 'go.bar').click();
  await settled(page);
  await expect(page).toHaveURL(/\/bar\//);
  await btn(page, 'bar.3d').click();
  await expect(page.getByTestId('bar-main')).toHaveAttribute('data-fold', '1');
  await btn(page, 'bar.layers').click();
  await expect(page.getByTestId('bar-main')).toHaveAttribute('data-fold', '0');
  await btn(page, 'go.cause').click();
  await settled(page);
  await expect(page).toHaveURL(/\/cause/);
  await expect(page.getByText(/근거 수준/)).toBeVisible({ timeout: 30_000 }); // (the bar's roll: ⑤ computes it — one roll: no verdict card)
  await btn(page, 'cause.data').click();
  await expect(btn(page, 'cause.data')).toHaveClass(/\bon\b/);
  await btn(page, 'cause.copy').click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/^\[원인 분석\]/);
  expect(problems).toEqual([]);
});

test('B-3 · B-4 · B-5: a place button marks the place; a screen command waits for its screen\'s data; double clicks fold again', async ({ page }) => {
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  await btn(page, 'roll.matrix').click();
  await expect(page.locator('section[aria-label="롤 매트릭스"]')).toHaveClass(/ns-flash/); // B-3 (already in view: still a visible answer)
  await page.goto('/data');
  await settled(page);
  await ribbon(page).getByRole('tab', { name: 'Bar 분석' }).click();
  await btn(page, 'bar.3d').click(); // B-4: ④ offers 3D before its bar is read — the press must still land
  await expect(page).toHaveURL(/\/bar\//);
  await expect(page.getByTestId('bar-main')).toHaveAttribute('data-fold', '1', { timeout: 20_000 });
  await btn(page, 'bar.layers').click();
  const tab = ribbon(page).getByRole('tab', { name: '홈' });
  await page.getByTestId('ribbon-fold').click();
  await tab.dblclick(); // unfolds (and stays)
  await page.waitForTimeout(700);
  await expect(page.locator('.ns-ribbon .rbn')).toBeVisible();
  await tab.dblclick(); // B-5: folds again
  await expect(page.locator('.ns-ribbon .rbn')).toHaveCount(0);
});

test('J2 ③: what the ribbon does is folded on screen; 조건 · 롤 매트릭스 fold to one line; the old frame shows all', async ({ page }) => {
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  await expect(page.getByTestId('roll-foldbar')).toBeVisible();
  await expect(page.getByTestId('tab-trend')).toBeHidden();
  await expect(page.getByTestId('side-menu')).toBeHidden();
  await expect(page.getByTestId('fprun-value')).toBeHidden();
  await expect(page.locator('.mx-settings')).toBeHidden(); // (조건 folded at first)
  await page.getByTestId('fold-cond').click();
  await expect(page.locator('.mx-settings')).toBeVisible();
  await page.getByTestId('fold-mx').click();
  await expect(page.getByTestId('mx-row')).toBeHidden();
  await page.reload();
  await settled(page);
  await expect(page.getByTestId('mx-row')).toBeHidden(); // (kept)
  await page.goto('/roll/E2E?shell=old');
  await settled(page);
  await expect(page.getByTestId('roll-foldbar')).toHaveCount(0);
  await expect(page.getByTestId('tab-trend')).toBeVisible();
  await expect(page.getByTestId('mx-row')).toBeVisible();
  await expect(page.getByTestId('fprun-value')).toBeVisible();
});

test('J2 (나머지): ② 의 보기 · 품질 보고서와 ④ 의 층 홀짝은 리본이 함 — 화면 안은 접힘; 옛 틀은 그대로', async ({ page }) => {
  await page.goto('/equipment?shell=new');
  await settled(page);
  await expect(page.getByTestId('tl-view')).toBeHidden();
  await btn(page, 'eq.compare').click();
  await expect(page).toHaveURL(/view=compare/);
  await page.goto('/bar?shell=new');
  await settled(page);
  await expect(page.getByTestId('parity-select')).toBeHidden();
  await page.getByRole('navigation', { name: '리본 탭' }).getByRole('tab', { name: 'Bar 분석' }).click();
  await btn(page, 'chart.parity.odd').click();
  await expect(btn(page, 'chart.parity.odd')).toHaveClass(/\bon\b/);
  await btn(page, 'chart.parity.all').click();
  await page.goto('/equipment?shell=old');
  await settled(page);
  await expect(page.getByTestId('tl-view')).toBeVisible();
  await page.goto('/bar?shell=old');
  await settled(page);
  await expect(page.getByTestId('parity-select')).toBeVisible();
});
