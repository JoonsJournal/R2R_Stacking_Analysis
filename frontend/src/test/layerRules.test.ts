// The checkers first, on planted text (lesson 13): each must catch what it is for and pass what it is not for.
import { describe, expect, it } from 'vitest';
import words from '../../../config/layer_words.json';
import { badAllows, directionHits, importsOf, isNewFrame, pieces, RULES, CORE_ONLY, ruleHits, wordHits, type Allow, type Words } from './layerRules';

const W = words as unknown as Words;
const CORE = '/src/core/x/a.ts';

describe('L-1 words — the checker', () => {
  it('splits identifiers into whole pieces', () => {
    expect(pieces('rollZoom selLayer FP_DX uid2 scrollTop')).toEqual(['roll', 'zoom', 'sel', 'layer', 'fp', 'dx', 'uid', 'scroll', 'top']);
  });
  it('catches the process words it must catch', () => {
    for (const t of ['const rollZoom = 1', 'let selLayer', "label: '층 범위'", 'var(--side-roll)', '// the Datum line', "t('설비')", 'const rows = dataset', "'데이터 세트'", 'fprunCtx', 'from baro']) {
      expect(wordHits(CORE, t, W).length, t).toBeGreaterThan(0);
    }
  });
  it('passes what only looks like them', () => {
    for (const t of ['el.scrollTop = 0', 'const id = uuid', 'tier: 2', "'표시 층'", 'style.marginLeft = 4', 'margin-left: 4px', 'a title bar', 'the status-bar', 'barrier()', 'enroll()', 'equal(a, b)']) {
      expect(wordHits(CORE, t, W), t).toEqual([]);
    }
  });
  it('an allow line needs a reason and must be used', () => {
    const a: Allow = { path: 'core/x/a.ts', text: 'rollZoom', why: '' };
    const used = new Set<Allow>();
    const w2: Words = { ...W, allow: [a] };
    expect(wordHits(CORE, 'const rollZoom = 1', w2, used)).toEqual([]);
    expect(badAllows(w2, used)).toEqual(['no reason: core/x/a.ts rollZoom']);
    expect(badAllows({ ...W, allow: [{ path: 'core/y.ts', text: 'zzz', why: 'never matches' }] }, new Set())).toEqual(['allows nothing: core/y.ts zzz']);
  });
});

describe('L-3 direction — the checker', () => {
  it('reads static, dynamic, re-export and CSS imports', () => {
    const t = "import a from './a';\nexport { b } from '../b';\nconst c = import('./c');\nimport './side.css';\n@import url('./t.css');";
    expect(importsOf(t)).toEqual(['./a', '../b', './c', './side.css', './t.css']);
  });
  it('core may import core and the listed packages only', () => {
    const pk = W.packages.map((p) => p.name);
    expect(directionHits(CORE, "import { x } from '../y/z';\nimport { create } from 'zustand';", pk)).toEqual([]);
    expect(directionHits(CORE, "import x from '../../baro/x';", pk).map((h) => h.rule)).toEqual(['core->process']);
    expect(directionHits(CORE, "import x from '../../lib/link';", pk).map((h) => h.rule)).toEqual(['core->old']);
    expect(directionHits(CORE, "import * as THREE from 'three';", pk).map((h) => h.rule)).toEqual(['core-package']);
    expect(directionHits(CORE, 'const m = import(name);', pk).map((h) => h.rule)).toEqual(['built-import']);
  });
  it('the old frame imports neither core nor the process layer', () => {
    expect(directionHits('/src/views/V.tsx', "import { x } from '../core/platform';", []).map((h) => h.rule)).toEqual(['old->core']);
    expect(directionHits('/src/lib/l.ts', "import { x } from '../baro/index';", []).map((h) => h.rule)).toEqual(['old->process']);
    expect(directionHits('/src/main.tsx', "import { x } from './core/platform';\nimport y from './baro';", [])).toEqual([]);
  });
});

describe('C-3 · C-4 · K-1 · L-6 — the checkers', () => {
  const hits = (path: string, t: string, rules = RULES) => ruleHits(path, t, rules).map((h) => h.rule);
  it('C-3: secure-context features outside core/platform', () => {
    expect(hits('/src/core/ws/a.ts', 'await navigator.clipboard.writeText(t)')).toEqual(['C-3 secure-only']);
    expect(hits('/src/baro/x.ts', 'const id = crypto.randomUUID()')).toEqual(['C-3 secure-only']);
    expect(hits('/src/core/ws/a.ts', 'navigator?.locks.request()')).toEqual(['C-3 secure-only']);
    expect(hits('/src/core/platform/copy.ts', 'await navigator.clipboard.writeText(t)')).toEqual([]);
  });
  it("C-4: the old frame's names, except in the bridge", () => {
    expect(hits('/src/core/ws/a.ts', "localStorage.getItem('r2r.sel')")).toEqual(['C-4 old-name']);
    expect(hits('/src/baro/x.ts', "new BroadcastChannel('r2r-link')")).toEqual(['C-4 old-name']);
    expect(hits('/src/baro/legacy/bridge.ts', "sessionStorage.getItem('r2r.sel')")).toEqual([]);
    expect(hits('/src/core/ws/a.ts', "const place = 'anda.app.ws1.'")).toEqual([]);
  });
  it('K-1: spreading an array into a call', () => {
    expect(hits('/src/core/a.ts', 'const m = Math.max(...values)')).toEqual(['K-1 spread-call']);
    expect(hits('/src/core/a.ts', 'out.push(...more)')).toEqual(['K-1 spread-call']);
    expect(hits('/src/core/a.ts', 'const m = Math.max(a, b)')).toEqual([]);
  });
  it('L-6: no server path in core', () => {
    expect(hits('/src/core/a.ts', "const r = await fetch('/api/x')", CORE_ONLY)).toEqual(['L-6 server-path']);
    expect(hits('/src/core/a.ts', "const p = '/equipments/'", CORE_ONLY)).toEqual(['L-6 server-path']);
    expect(hits('/src/core/a.ts', 'const s = new EventSource(u)', CORE_ONLY)).toEqual(['L-6 server-path']);
    expect(hits('/src/core/a.ts', 'transport.ask(question)', CORE_ONLY)).toEqual([]);
  });
  it('the new frame is core and baro, tests aside', () => {
    expect(['/src/core/a.ts', '/src/baro/b.tsx', '/src/core/a.test.ts', '/src/views/V.tsx'].map(isNewFrame)).toEqual([true, true, false, false]);
  });
});
