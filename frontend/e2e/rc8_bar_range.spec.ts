// RC8 5장: ④ opened by an address with range=a-b alone (③'s span link, a kept link) shows that layer range — the colour
// range setting shares the key "range" and its default sync deleted a value that was not its own.
import { expect, test } from '@playwright/test';

test('④ with range= alone: the layer range is shown and stays in the address', async ({ page, request }) => {
  const ds = ((await (await request.get('/api/datasets')).json()) as { id: string; default?: boolean }[]).find((d) => d.default)?.id;
  const bars = (await (await request.get(`/api/equipments/E2E/bars${ds ? `?dataset=${ds}` : ''}`)).json()).bars as { uid: string; status: string; n_layers: number }[];
  const b = bars.find((x) => x.status === 'valid' && x.n_layers >= 60)!;
  await page.goto(`/bar/u/${encodeURIComponent(b.uid)}?range=20-40`);
  await expect(page.locator('[data-range]').first()).toHaveAttribute('data-range', '20-40', { timeout: 30_000 });
  await expect(page).toHaveURL(/range=20-40/);
});
