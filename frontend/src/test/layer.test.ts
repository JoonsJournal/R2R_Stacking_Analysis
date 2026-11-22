// The rules over the real files (docs/v070/arch/ARCH_시험 2 · 4 · 8): L-1 · L-2 · L-3 · L-6 · C-3 · C-4 · K-1.
// L-4: core's tests run on the invented process (core/testkit). L-5 (terms) starts with core/terms.
import { describe, expect, it } from 'vitest';
import words from '../../../config/layer_words.json';
import { KINDS } from '../core/testkit/process';
import { badAllows, CORE_ONLY, directionHits, isNewFrame, ruleHits, RULES, sideOf, wordHits, type Allow, type Hit, type Words } from './layerRules';

const W = words as unknown as Words;
const files = import.meta.glob(['/src/**/*.{ts,tsx,css,json}', '!/src/**/*.d.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const show = (hs: Hit[]) => hs.map((h) => `${h.path}:${h.line} [${h.rule}] ${h.text}`);
const core = Object.entries(files).filter(([p]) => sideOf(p) === 'core');

describe('the common layer (frontend/src/core)', () => {
  it('has files (the scan is not empty)', () => {
    expect(core.length).toBeGreaterThan(0);
  });
  it('L-1: no word of this process', () => {
    const used = new Set<Allow>();
    const hs = core.flatMap(([p, t]) => wordHits(p, t, W, used));
    expect(show(hs)).toEqual([]);
    expect(badAllows(W, used)).toEqual([]);
  });
  it('L-2: no id registered by the process layer', () => {
    // ids registered in baro/** (kinds, windows, analyses, units): `id: '…'` in the registration objects
    const ids = new Set<string>();
    for (const [p, t] of Object.entries(files)) {
      if (sideOf(p) !== 'process') continue;
      for (const m of t.matchAll(/\bid:\s*['"]([a-z][a-z0-9-]{2,})['"]/g)) ids.add(m[1]);
    }
    const hs: string[] = [];
    for (const [p, t] of core) for (const id of ids) if (new RegExp(`['"\`]${id}['"\`]`).test(t)) hs.push(`${p} ${id}`);
    expect(hs).toEqual([]);
  });
  it('L-6: no server path', () => {
    expect(show(core.flatMap(([p, t]) => ruleHits(p, t, CORE_ONLY)))).toEqual([]);
  });
});

describe('the import direction (L-3)', () => {
  it('core imports core and the listed packages; the old frame imports neither core nor baro', () => {
    const pk = W.packages.map((p) => p.name);
    const hs = Object.entries(files).filter(([p]) => /\.(ts|tsx|css)$/.test(p)).flatMap(([p, t]) => directionHits(p, t, pk));
    expect(show(hs)).toEqual([]);
  });
});

describe('the new frame (core + baro)', () => {
  it('C-3 · C-4 · K-1: no secure-only feature outside core/platform, no old name outside the bridge, no spread call', () => {
    const hs = Object.entries(files).filter(([p]) => isNewFrame(p)).flatMap(([p, t]) => ruleHits(p, t, RULES));
    expect(show(hs)).toEqual([]);
  });
  it("core/platform's storage place starts with anda.<app>.", () => {
    const t = files['/src/core/platform/store.ts'];
    expect(t).toContain('`anda.${app}.ws${shape}.`');
  });
});

describe('L-4: core runs on an invented process (ARCH_08 6.6 · review S2-8b)', () => {
  it('the invented process has two trees and two positional kinds that convert', () => {
    const roots = KINDS.filter((k) => !k.parent && !k.positional);
    const pos = KINDS.filter((k) => k.positional && k.family && k.convert);
    expect(roots.length).toBeGreaterThanOrEqual(2);
    expect(new Set(pos.map((k) => k.family)).size).toBeLessThan(pos.length); // two of one family
  });
  it("core's tests that need a tree use the invented one, never the process side", () => {
    const tests = Object.entries(files).filter(([p]) => /\/src\/core\/(?!platform\/|testkit\/).*\.test\.ts$/.test(p));
    expect(tests.length).toBeGreaterThan(0);
    for (const [p, t] of tests) expect(t, p).toMatch(/from '\.\.\/testkit\//);
  });
});

describe('the mock-up never ships (3-4)', () => {
  const html = import.meta.glob('/*.html', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  it('index.html and the app never load the mock; the mock waits for VITE_ANDA_MOCK', () => {
    expect(html['/index.html']).not.toMatch(/mock/);
    for (const [p, t] of Object.entries(files)) if (sideOf(p) !== 'root' || !p.startsWith('/src/mock/')) expect(t, p).not.toMatch(/['"][./]*mock\//);
    expect(files['/src/mock/main.tsx']).toContain("VITE_ANDA_MOCK !== '1'");
  });
});

describe('colours by name only (docs/v070/ui/UI_01 7)', () => {
  it('core holds no raw colour outside tokens.json, and text-1 is reached only through the roles', () => {
    const raw: string[] = [], bright: string[] = [];
    for (const [p, t] of core) {
      if (p.endsWith('/style/tokens.json')) continue;
      t.split(/\r?\n/).forEach((l, i) => {
        if (/#[0-9a-fA-F]{3,8}\b(?![-\w])|\brgba?\(/.test(l.replace(/\/\/.*$|\/\*.*?\*\//g, ''))) raw.push(`${p}:${i + 1} ${l.trim()}`);
        if (/var\(--text-1\)/.test(l) && !p.endsWith('/style/roles.css')) bright.push(`${p}:${i + 1}`);
      });
    }
    expect(raw).toEqual([]);
    expect(bright).toEqual([]);
  });
});
