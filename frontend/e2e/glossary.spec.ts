// docs/GLOSSARY.md on the screens (4단계): ① ② ③ ④ — the visible text and every tooltip — use none of the
// forbidden words. Fixture: scripts/e2e_fixture.py (file dataset E2E).
import { expect, type Page, test } from '@playwright/test';
import { heatmapFirst } from './util';

heatmapFirst();

const FORBIDDEN: RegExp[] = [/품번/, /장비/, /호기/, /레이어/, /A층|B층/, /기존 기준/, /\bR0\b/, /비활성/, /적층 중(?!단)/, /진행 중 구간/,
  /잘린 롤/, /잘린 bar/, /기준값/, /탐색 N/, /계산 E/, /bar 중앙값/,
  /\|t\|\s*[>≤<]/, /기준 [\d–]/, // significance is 't 값'; '기준' is the Datum's word only
  /\((?:[A-QS-Z]\d{1,2})(?:[,·)\s])/]; // fix 22 (R1 = a roll): no plan codes ("(G3)", "(G6, …") on the screens

// PLAN A12: an index / factor name of the dictionary (GET /settings names) never stands in Korean alone — it is
// "한글 (English)", or English with a tooltip in narrow places. Checked for the names below; the exceptions are
// Korean words that are also plain words in a sentence (EXEMPT, with the reason).
const STRICT = ['group_trend', 'group_jitter', 'f_envelope', 'f_scale_jitter', 'f_rotation_jitter', 'f_shear_jitter', 'f_residual',
  'tilt_md', 'tilt_cd', 'f_scale_drift', 'scale_profile', 'what_if', 'datum_bias', 'decisive_point', 'main_factor'];
const EXEMPT: Record<string, string> = {
  초기: '"초기 20층" 처럼 층 범위를 말하는 일반어 (갈래 이름은 "초기 (Datum offset)")',
  경사: '"경사 불량"(DB E 판정) 등 일반어 — 카드·지수 선택은 "경사 (Tilt)"',
  '최종 등급': '범례·버튼의 표시 방식 이름 — 지수 선택은 사전 이름',
};
const RETIRED = [/흩어짐/, /배율 기타/, /회전 기타/, /분해 잔차/]; // the A11 renames: the old factor names are gone

async function words(page: Page): Promise<string> {
  return page.evaluate(() => [document.body.innerText,
    ...Array.from(document.querySelectorAll('[title]')).map((e) => e.getAttribute('title') ?? ''),
    ...Array.from(document.querySelectorAll('[aria-label]')).map((e) => e.getAttribute('aria-label') ?? '')].join('\n'));
}

for (const [name, url, ready] of [
  ['① 데이터', '/data', 'server-info'],
  ['② 설비', '/equipment', 'ab-datum'],
  ['③ 롤', '/roll/E2E?rolls=R1&parity=odd&range=fixed', 'layer-heatmaps'],
  ['④ Bar', '/bar/u/E2E|P1|20261023T080000|Bar1|S1?layer=60&parity=odd', 'bar-page'],
  ['③ 품질 사슬', '/roll/E2E?rolls=R1&tab=chain', 'quality-chain'],  // fix 22: these screens too
  ['③ 마진·Grade', '/roll/E2E?rolls=R1&tab=margin', 'margin-grade'],
  ['③ Datum 추세', '/roll/E2E?rolls=R1&tab=datum', 'datum-trend'],
  ['② 설비 비교', '/equipment?view=compare', 'cmp-none'],
] as const) {
  test(`${name}: no forbidden term (docs/GLOSSARY.md)`, async ({ page }) => {
    await page.goto(url);
    await expect(page.getByTestId(ready).first()).toBeVisible();
    await page.waitForTimeout(500);
    const text = await words(page);
    expect(text.length).toBeGreaterThan(300); // the page was read
    const hits = FORBIDDEN.filter((re) => re.test(text)).map((re) => `${re} → ${text.match(re)?.[0]}`);
    expect(hits).toEqual([]);
    expect(RETIRED.filter((re) => re.test(text)).map(String)).toEqual([]);
    const names = (await (await page.request.get('/api/settings')).json()).names as Record<string, { ko: string; en: string }>;
    const alone: string[] = [];
    for (const k of STRICT) {
      const e = names[k];
      if (!e || EXEMPT[e.ko]) continue;
      const esc = e.ko.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      for (const m of text.matchAll(new RegExp(esc, 'g'))) {
        if (!text.startsWith(` (${e.en})`, (m.index ?? 0) + e.ko.length)) alone.push(`${e.ko} @${text.slice(Math.max(0, (m.index ?? 0) - 15), (m.index ?? 0) + 25).replace(/\n/g, ' ')}`);
      }
    }
    expect(alone, '한글만 단독 지표 이름 0건').toEqual([]);
  });
}

test('③ 품질 사슬 third row: the index named "한글 (English)" of the dictionary for every choice (rc4: never "Envelope")', async ({ page }) => {
  await page.goto('/roll/E2E?rolls=R1&tab=chain');
  await expect(page.getByTestId('quality-chain').first()).toBeVisible();
  const names = Object.values((await (await page.request.get('/api/settings')).json()).names as Record<string, { ko: string; en: string }>)
    .map((e) => `${e.ko} (${e.en})`);
  const label = page.getByTestId('chain-metric-label');
  const opts = await page.locator('#qc-metric option').evaluateAll((es) => es.map((e) => (e as HTMLOptionElement).value));
  expect(opts.length).toBeGreaterThan(5);
  for (const v of opts) {
    await page.locator('#qc-metric').selectOption(v);
    await expect(label).toHaveText(/\S+ \(.+\)$/);
    expect(names, `${v} → ${await label.textContent()}`).toContain(await label.textContent());
  }
  await page.locator('#qc-metric').selectOption('Envelope');
  await expect(label).toHaveText('포락 흔들림 (Envelope RMS)');
});

test('④ layer detail names its axes in the axis colours of the 3D and the profiles (#13)', async ({ page }) => {
  await page.goto('/bar/u/E2E|P1|20261023T080000|Bar1|S1?layer=60');
  const ax = page.getByTestId('detail-axes');
  await expect(ax).toContainText('MD');
  await expect(ax).toContainText('CD');
  const fills = await ax.locator('text').evaluateAll((es) => es.map((e) => e.getAttribute('fill')));
  expect(fills).toEqual(['#C25E00', '#1F5FBF']);
});
