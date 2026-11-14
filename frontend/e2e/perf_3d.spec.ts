// ④ 3D rotation cost under software rendering (Chrome with SwiftShader, as Edge without graphics
// acceleration): mean requestAnimationFrame interval while the stack is dragged round. Measurement only —
// runs with PERF=1 (npx playwright test perf_3d --project=seoul), prints a table line per bar size.
import { expect, test } from '@playwright/test';

test.skip(!process.env.PERF, 'measurement: PERF=1');
test.use({ launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });

const BARS = [['파일 120층', '/bar/u/E2E|P1|20261023T080000|Bar1|S1?layer=60']];

for (const [name, url] of BARS) for (const gfx of (process.env.PERF_GFX ?? 'auto').split(',')) {
  test(`rotate ${name} ${gfx}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript((g) => localStorage.setItem('r2r.ui.gfx', g), gfx);
    await page.addInitScript(() => {
      const w = window as unknown as { __prog: number; __stack: Record<string, number> };
      w.__prog = 0; w.__stack = {};
      for (const C of [WebGLRenderingContext, WebGL2RenderingContext]) {
        const orig = C.prototype.createProgram;
        C.prototype.createProgram = function (this: WebGLRenderingContext) {
          w.__prog++;
          const st = (new Error().stack ?? '').split('\n').slice(2, 9).map((l) => l.trim().replace(/\(http[^)]*\/([^/?)]*)[^)]*\)/, '($1)')).join(' < ');
          w.__stack[st] = (w.__stack[st] ?? 0) + 1;
          return orig.call(this);
        };
      }
    });
    await page.goto(url + (process.env.PERF_Q ?? ''));
    await expect(page.getByTestId('bar-3d')).toHaveAttribute('data-y1', /\d/);
    await page.waitForTimeout(1000);
    const renderer = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return ext ? String(gl!.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown';
    });
    const box = (await page.getByTestId('bar-3d').boundingBox())!;
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    await page.evaluate(() => {
      const w = window as unknown as { __dt: number[]; __on: boolean };
      w.__dt = []; w.__on = true;
      let last = performance.now();
      const tick = (t: number) => { w.__dt.push(t - last); last = t; if (w.__on) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    const prog0 = await page.evaluate(() => (window as unknown as { __prog: number }).__prog);
    const cdp = process.env.PERF_PROFILE ? await page.context().newCDPSession(page) : null;
    if (cdp) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.start'); }
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    for (let i = 0; i < 120; i++) await page.mouse.move(cx + 150 * Math.sin(i / 10), cy + 40 * Math.cos(i / 15));
    await page.mouse.up();
    if (cdp) {
      const { profile } = await cdp.send('Profiler.stop') as { profile: { nodes: { id: number; callFrame: { functionName: string; url: string; lineNumber: number } }[]; samples: number[]; timeDeltas: number[] } };
      const self = new Map<number, number>();
      profile.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + (profile.timeDeltas[i] ?? 0)));
      const byFn = new Map<string, number>();
      for (const nd of profile.nodes) {
        const k = `${nd.callFrame.functionName || '(anon)'} ${nd.callFrame.url.split('/').pop()}:${nd.callFrame.lineNumber}`;
        byFn.set(k, (byFn.get(k) ?? 0) + (self.get(nd.id) ?? 0));
      }
      const total = [...byFn.values()].reduce((a, b) => a + b, 0);
      [...byFn.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18).forEach(([k, v]) => console.log(`PROF ${(100 * v / total).toFixed(1)}% ${k}`));
    }
    const dt = await page.evaluate(() => {
      const w = window as unknown as { __dt: number[]; __on: boolean };
      w.__on = false;
      return w.__dt.slice(2);
    });
    const prog = await page.evaluate(() => (window as unknown as { __prog: number }).__prog);
    if (process.env.PERF_PROFILE) {
      const st = await page.evaluate(() => (window as unknown as { __stack: Record<string, number> }).__stack);
      Object.entries(st).sort((a, b) => b[1] - a[1]).slice(0, 4).forEach(([k, v]) => console.log(`PROG ${v} ${k}`));
    }
    console.log(`PERF programs created while rotating: ${prog - prog0}`);
    const mean = dt.reduce((a, b) => a + b, 0) / dt.length;
    const p95 = [...dt].sort((a, b) => a - b)[Math.floor(dt.length * 0.95)];
    console.log(`PERF ${name} ${gfx} | renderer ${renderer} | frames ${dt.length} | mean ${mean.toFixed(1)} ms | p95 ${p95.toFixed(1)} ms`);
  });
}
