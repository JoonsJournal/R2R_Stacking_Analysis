// ① DB loads added to an existing dataset (seeded test SQL Server; skipped when it is not running).
// Site "merge" reads log.BarsData_e2e, a copy of the seed this spec resets and appends to; site
// "test2" plays another site. Expected counts come from docker/seed_manifest.json.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';

interface Roll { equip: string; roll: string; first_time: string; last_time: string; bars: unknown[] }
const truth = (): { rolls: Roll[] } => JSON.parse(readFileSync(new URL('../../docker/seed_manifest.json', import.meta.url), 'utf8'));
const seed = (arg: string) => execSync(`uv run python ../scripts/seed_mssql.py ${arg}`, { cwd: new URL('../../backend', import.meta.url).pathname, stdio: 'pipe' });
const DAY = (d: number) => ({ from: `2026-11-0${d}T00:00`, to: `2026-11-0${d}T23:59` });

async function dbOn(page: Page) {
  const r = await page.request.get('/api/sites');
  return ((await r.json()) as { sites: { id: string }[] }).sites.some((s) => s.id === 'merge');
}

async function form(page: Page, site: string, day: number, models = '') {
  if ((await page.locator('#db-site').inputValue()) !== site) await page.locator('#db-site').selectOption(site);
  await expect(page.getByTestId('db-status')).toContainText('연결됨', { timeout: 15_000 });
  await page.getByLabel('조회 시작').fill(DAY(day).from);
  await page.getByLabel('조회 끝').fill(DAY(day).to);
  await page.getByLabel('모델 (부분 일치').fill(models);
  // the counts below are for whole rolls on both sides of midnight (advanced option); the default boundary
  // "시각으로 자르기" joins cut bars instead — backend/tests/test_db_stitch.py
  if (!(await page.getByLabel('롤 완결 (고급 · 시험 중)').isVisible())) await page.getByText('고급 (시험 중').click();
  await page.getByLabel('롤 완결 (고급 · 시험 중)').check();
}

async function load(page: Page) {
  await page.getByRole('button', { name: '로드', exact: true }).click();
  return finished(page);
}

async function finished(page: Page) {
  await expect(page.getByText('데이터 로드 — 완료')).toBeVisible({ timeout: 90_000 });
  await page.getByRole('button', { name: '여기 머물기' }).click(); // stay on the summary (it moves on after 3 s)
  const text = await page.getByTestId('merge-summary').innerText();
  expect(await page.getByTestId('toast').allInnerTexts()).toEqual([]); // no stray notice (e.g. "dataset not found")
  await page.getByText('닫기', { exact: true }).click();
  return text;
}

test.describe.configure({ mode: 'serial' });

// a failing step must not leave its dataset behind as everybody's default (later specs would open it)
test.afterEach(async ({ request }) => {
  const list = (await (await request.get('/api/datasets')).json()) as { id: string; name: string }[];
  for (const d of list.filter((x) => x.name.startsWith('e2e-merge-'))) await request.delete(`/api/datasets/${d.id}`);
});

test('① add to an existing dataset: new / duplicate / updated counts, ② refreshes, another site refused', async ({ page }) => {
  test.skip(!(await dbOn(page)), 'test SQL Server not running');
  test.setTimeout(300_000);
  seed('--e2e-reset');
  const rolls = truth().rolls;
  const bars = (rs: Roll[]) => rs.reduce((n, r) => n + r.bars.length, 0);
  const touching = (d: number) => rolls.filter((r) => r.first_time <= `${DAY(d).to}:59` && r.last_time >= `${DAY(d).from}:00`);
  const [D2, D3, D4] = [2, 3, 4];
  const both = touching(D3).filter((r) => touching(D2).includes(r)); // the SEQ4 roll across midnight (read whole twice)

  await page.goto('/data');
  await form(page, 'merge', 2);
  await page.locator('select#db-target').selectOption('new');
  await page.getByLabel('DB 데이터셋 이름').fill(`e2e-merge-${Date.now()}`);
  await page.getByRole('button', { name: '조회 미리보기' }).click();
  await expect(page.getByTestId('db-target')).toHaveText('→ 새 데이터셋');
  expect(await load(page)).toContain(`신규 ${bars(touching(D2))} / 갱신 0 / 중복 건너뜀 0`);
  const ds = new URL(page.url()).searchParams.get('dataset')!;
  // the default target is now the dataset this site's last load went into
  await expect(page.locator('select#db-target')).toHaveValue(ds);

  await form(page, 'merge', 3);
  await page.getByRole('button', { name: '조회 미리보기' }).click();
  await expect(page.getByTestId('db-target')).toContainText(`(2026-11-02 ~ 2026-11-03 · bar ${bars(touching(D2))})`);
  expect(await load(page)).toContain(`신규 ${bars(touching(D3)) - bars(both)} / 갱신 0 / 중복 건너뜀 ${bars(both)}`);
  // ① updates at once: the target chip has the dataset's new bar count (valid bars; NG ones not counted)
  const nBars = ((await (await page.request.get('/api/datasets')).json()) as { id: string; n_bars: number }[]).find((d) => d.id === ds)!.n_bars;
  expect(nBars).toBeGreaterThan(bars(touching(D2)));
  await expect(page.getByTestId('db-target')).toContainText(`· bar ${nBars})`);
  // the same day again: nothing new
  expect(await load(page)).toContain(`신규 0 / 갱신 0 / 중복 건너뜀 ${bars(touching(D3))}`);

  // 11/4 while ② is open: the timeline gets the new rolls without a reload
  await page.getByRole('link', { name: /적층 설비 보기/ }).click();
  await expect(page.getByTestId('tl-roll')).toHaveCount(new Set([...touching(D2), ...touching(D3)]).size);
  await page.getByRole('link', { name: /데이터 로드/ }).click();
  await form(page, 'merge', 4);
  await page.getByRole('button', { name: '로드', exact: true }).click();
  await page.getByRole('button', { name: '최소화' }).click();
  await page.getByRole('link', { name: /적층 설비 보기/ }).click();
  await expect(page.getByTestId('tl-roll')).toHaveCount(rolls.length, { timeout: 90_000 });
  await page.getByRole('button', { name: '열기' }).click();
  await expect(page.getByTestId('auto-move')).toContainText('이동 멈춤'); // finished while minimised: no automatic move
  await expect(page.getByTestId('merge-summary')).toContainText(`신규 ${bars(touching(D4))} / 갱신 0`);
  await page.getByText('닫기', { exact: true }).click();

  // the still-stacking bar grows in the DB → the same day again = 1 updated
  seed('--e2e-append');
  await page.getByRole('link', { name: /데이터 로드/ }).click();
  await form(page, 'merge', 4);
  expect(await load(page)).toContain(`신규 0 / 갱신 1 / 중복 건너뜀 ${bars(touching(D4)) - 1}`);

  // another site into this dataset: refused with the reason, 로드 disabled
  await form(page, 'test2', 3);
  await page.locator('select#db-target').selectOption(ds);
  await page.getByRole('button', { name: '조회 미리보기' }).click();
  await expect(page.getByTestId('merge-refused')).toContainText('다른 사이트(merge)');
  await expect(page.getByRole('button', { name: '로드', exact: true })).toBeDisabled();
  expect((await page.request.delete(`/api/datasets/${ds}`)).ok()).toBeTruthy();
});

test('① a model the dataset lacks is one warning (not blocked); a dataset other than the one on screen is asked', async ({ page }) => {
  test.skip(!(await dbOn(page)), 'test SQL Server not running');
  test.setTimeout(240_000);
  await page.goto('/data');
  await form(page, 'merge', 2, 'MODEL-Y');
  await page.locator('select#db-target').selectOption('new');
  await page.getByLabel('DB 데이터셋 이름').fill(`e2e-merge-y-${Date.now()}`);
  await load(page);
  const ds = new URL(page.url()).searchParams.get('dataset')!;
  // MODEL-X into a MODEL-Y dataset: one warning on the preview, no dialog, the load runs
  await form(page, 'merge', 3);
  await page.getByRole('button', { name: '조회 미리보기' }).click();
  await expect(page.getByTestId('merge-models')).toContainText('없던 모델 1종(MODEL-X)');
  await page.getByRole('button', { name: '로드', exact: true }).click();
  await expect(page.getByText('데이터 로드 — 완료')).toBeVisible({ timeout: 90_000 });
  await page.getByRole('button', { name: '여기 머물기' }).click();
  await expect(page.getByText(/데이터셋에 없던 모델 1종 추가/)).toHaveCount(1); // the load log says it once
  await expect(page.getByTestId('merge-summary')).toContainText('신규');
  await page.getByText('닫기', { exact: true }).click();
  // another dataset on screen: the target (this site's last) differs → asked before loading
  const other = ((await (await page.request.get('/api/datasets')).json()) as { id: string; name: string }[]).find((d) => d.name === 'e2e')!.id;
  await page.goto(`/data?dataset=${other}`);
  await form(page, 'merge', 3, 'MODEL-Y');
  await expect(page.locator('select#db-target')).toHaveValue(ds);
  await expect(page.getByTestId('db-target')).toContainText('추가 대상:');
  await page.getByRole('button', { name: '로드', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('다른 데이터셋에 추가합니다 — 계속할까요?');
  await page.getByRole('dialog').getByRole('button', { name: '추가' }).click();
  expect(await finished(page)).toContain('신규');
  await expect(page).toHaveURL(new RegExp(`dataset=${ds}`));
  expect((await page.request.delete(`/api/datasets/${ds}`)).ok()).toBeTruthy();
});
