// ④ 3D direction marks are scene objects (B-1): the MD / CD arrows and the corner gizmo turn with the
// camera. For every preset the on-screen direction of a unit step along MD / CD matches the camera
// basis of that preset (three.js lookAt with world up +y; scene x = MD, y = height, z = −CD), and a
// mouse drag rotates them.
import { expect, type Page, test } from '@playwright/test';

const BAR = '/bar/u/E2E|P1|20261023T080000|Bar1|S1';
const DIRS: Record<string, [number, number, number]> = { front: [0, 0, 1], side: [1, 0, 0], top: [0, 1, 0.0001], iso: [30, 24, 34] };
type V = [number, number, number];
const norm = (v: V): V => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** expected screen direction (x right, y down) of a world unit vector for a preset, or null if it points at the camera */
function expected(view: string, w: V): [number, number] | null {
  const z = norm(DIRS[view]);
  const right = norm(cross([0, 1, 0], z));
  const up = cross(z, right);
  const sx = dot(w, right), sy = -dot(w, up);
  const l = Math.hypot(sx, sy);
  return l < 0.2 ? null : [sx / l, sy / l];
}

async function screenDirs(page: Page) {
  await page.waitForTimeout(400); // camera fit + damping settle
  const a = await page.evaluate(() => (window as unknown as { __r2rAxes: Record<string, [number, number]> }).__r2rAxes);
  const d = (k: string) => { const v = [a[k][0] - a.o[0], a[k][1] - a.o[1]]; const l = Math.hypot(v[0], v[1]); return { v: [v[0] / (l || 1), v[1] / (l || 1)], l }; };
  return { md: d('md'), cd: d('cd') };
}

test('MD / CD arrows point the way the camera of each preset sees them', async ({ page }) => {
  await page.goto(BAR);
  await expect(page.getByTestId('axis-md')).toHaveText('MD');
  await expect(page.getByTestId('axis-cd')).toHaveText('CD');
  for (const [view, label] of [['front', '정면'], ['side', '측면'], ['top', '상면'], ['iso', '등각']] as const) {
    await page.getByRole('group', { name: '시점' }).getByRole('button', { name: label }).click();
    const got = await screenDirs(page);
    for (const [k, w] of [['md', [1, 0, 0]], ['cd', [0, 0, -1]]] as const) {
      const e = expected(view, w as V);
      const g = got[k];
      if (e == null) expect(g.l, `${view} ${k}: points at the camera → no screen length`).toBeLessThan(2);
      else {
        expect(g.l, `${view} ${k} visible`).toBeGreaterThan(2);
        expect(g.v[0] * e[0] + g.v[1] * e[1], `${view} ${k} direction`).toBeGreaterThan(0.97);
      }
    }
  }
  // front: MD to the right; top: MD right and CD up
  await page.getByRole('group', { name: '시점' }).getByRole('button', { name: '상면' }).click();
  const top = await screenDirs(page);
  expect(top.md.v[0]).toBeGreaterThan(0.97);
  expect(top.cd.v[1]).toBeLessThan(-0.97);
});

test('the arrows turn with the camera when the bar is rotated by mouse', async ({ page }) => {
  await page.goto(BAR);
  await page.getByRole('group', { name: '시점' }).getByRole('button', { name: '등각' }).click();
  const before = await screenDirs(page);
  const box = (await page.getByTestId('bar-3d').boundingBox())!;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 160, cy, { steps: 10 });
  await page.mouse.up();
  const after = await screenDirs(page);
  const cos = before.md.v[0] * after.md.v[0] + before.md.v[1] * after.md.v[1];
  expect(cos, 'MD arrow direction changed on screen').toBeLessThan(Math.cos((15 * Math.PI) / 180));
});
