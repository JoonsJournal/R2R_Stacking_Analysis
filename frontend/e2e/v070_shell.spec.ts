// v0.7.0 G0 (plan 2.2): one mark at the end of the address picks the frame, remembered in this browser; the screens
// under it (address, dataset) stay as they are. The rc8 specs run on the old frame (playwright.config VITE_R2R_SHELL).
import { expect, test } from '@playwright/test';
import { settled, watch } from './util';

test('?shell=new opens the new frame; [옛 틀] goes back and is remembered; ?shell=new comes back', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  await expect(page.locator('.nshell')).toBeVisible();
  await expect(page.getByTestId('roll-summary-title')).toBeVisible(); // the screen itself is untouched
  await expect(page.getByRole('navigation', { name: '분석 단계' })).toHaveCount(0);

  await page.getByTestId('shell-to-old').click();
  await expect(page.getByRole('navigation', { name: '분석 단계' })).toBeVisible();
  await expect(page.locator('.nshell')).toHaveCount(0);
  expect(new URL(page.url()).searchParams.get('shell')).toBeNull(); // the stale mark is dropped
  expect(new URL(page.url()).pathname).toBe('/roll/E2E');

  await page.reload();
  await settled(page);
  await expect(page.getByRole('navigation', { name: '분석 단계' })).toBeVisible(); // remembered

  await page.goto('/equipment?shell=new');
  await settled(page);
  await expect(page.locator('.nshell')).toBeVisible();
  await page.goto('/cause');
  await settled(page);
  await expect(page.locator('.nshell')).toBeVisible(); // remembered the other way
  expect(problems).toEqual([]);
});

test('new frame: the five screens open from the ribbon buttons', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/data?shell=new');
  await settled(page);
  // (the screen's own tab: the ribbon follows the screen a moment after it opens — the next tab is pressed only after that,
  //  or that follow takes the pressed tab away; FLAKY 11/24 — the second flake, a race of the test: U-86)
  for (const [tab, cmd, path, rtab] of [['설비 분석', 'eq.timeline', '/equipment', 'eq'], ['설비 분석', 'go.roll', '/roll/', 'ro'], ['롤 분석', 'go.bar', '/bar/', 'ba'],
    ['롤 분석', 'go.cause', '/cause', 'ca'], ['파일', 'go.data', '/data', 'home']] as const) {
    await page.getByRole('navigation', { name: '리본 탭' }).getByRole('tab', { name: tab }).click();
    await page.locator(`.ns-ribbon [data-cmd="${cmd}"]`).first().click();
    await settled(page);
    await expect(page).toHaveURL(new RegExp(path.replace(/\//g, '\\/')));
    await expect(page.locator('.nshell')).toBeVisible();
    await expect(page.locator(`[data-rtab="${rtab}"]`)).toHaveAttribute('aria-selected', 'true');
  }
  expect(problems).toEqual([]);
});

test('G1: the new frame takes the v0.7.0 colour names and the shipped fonts; the old frame keeps v0.6', async ({ page }) => {
  const fontReqs: string[] = [];
  page.on('request', (r) => { if (/\.woff2?($|\?)/.test(r.url()) || /fonts\.(googleapis|gstatic)/.test(r.url())) fontReqs.push(r.url()); });
  await page.goto('/equipment?shell=new');
  await settled(page);
  const v = await page.evaluate(async () => {
    await document.fonts.ready;
    const cs = getComputedStyle(document.documentElement);
    return { shell: document.documentElement.dataset.shell, theme: document.documentElement.dataset.theme, ink: cs.getPropertyValue('--ink').trim(),
      text: cs.getPropertyValue('--text').trim(), dom: document.querySelector('.nshell')?.getAttribute('data-dom'),
      font: getComputedStyle(document.body).fontFamily, pretendard: document.fonts.check('14px Pretendard') };
  });
  expect(v).toMatchObject({ shell: 'new', theme: 'light', ink: '#0F172A', dom: 'eq', pretendard: true });
  expect(v.font).toMatch(/^Pretendard/);
  expect(fontReqs.length).toBeGreaterThan(0);
  for (const u of fontReqs) expect(new URL(u).origin).toBe(new URL(page.url()).origin); // never the internet
  await expect(page.locator('.nshell svg[data-icon="a-mark"]')).toBeVisible();

  await page.goto('/equipment?shell=old');
  await settled(page);
  const o = await page.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    return { shell: document.documentElement.dataset.shell, theme: document.documentElement.dataset.theme ?? null, ink: cs.getPropertyValue('--ink').trim(), text: cs.getPropertyValue('--text').trim(), font: getComputedStyle(document.body).fontFamily };
  });
  expect(o).toMatchObject({ shell: 'old', theme: null, ink: '', text: '#1C1F24' });
  expect(o.font).toMatch(/^"Noto Sans KR"/);
});

test('B-1: an unknown address ends on ② (rc8 stopped on a blank / — the dataset mark was written over the move)', async ({ page }) => {
  for (const mark of ['new', 'old']) {
    await page.goto(`/no/such/page?shell=${mark}`);
    await settled(page);
    await expect(page).toHaveURL(/\/equipment\?.*dataset=/);
  }
});

test('B-2: the frame mark is read once — Back after [옛 틀] stays on the old frame', async ({ page }) => {
  await page.goto('/equipment?shell=new');
  await settled(page);
  expect(new URL(page.url()).searchParams.get('shell')).toBeNull(); // taken off the address at once
  await page.goto('/roll/E2E');
  await settled(page);
  await page.getByTestId('shell-to-old').click();
  await page.goBack();
  await settled(page);
  await expect(page).toHaveURL(/\/equipment/);
  await expect(page.getByRole('navigation', { name: '분석 단계' })).toBeVisible();
  await expect(page.locator('.nshell')).toHaveCount(0);
});

test('R1-1: the new frame does not open "바뀐 것" by itself; 도움말 › 바뀐 것 opens it and Esc closes it', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); }); // (as a person's browser)
  await page.goto('/equipment?shell=new');
  await settled(page);
  await expect(page.getByTestId('changelog')).toHaveCount(0);
  await page.getByRole('navigation', { name: '리본 탭' }).getByRole('tab', { name: '도움말' }).click();
  await page.locator('.ns-ribbon [data-cmd="help.changes"]').click();
  await expect(page.getByTestId('ns-panel')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('ns-panel')).toHaveCount(0);
});
