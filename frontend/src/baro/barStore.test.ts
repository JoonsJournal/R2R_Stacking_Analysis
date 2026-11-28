// 6단계 걸음 1: every value of the old store the Bar screen reads or sets has its owner (barStore) — a new one read there
// and not decided fails here (the order of changing them one at a time comes from this table).
import { describe, expect, it } from 'vitest';
import { BAR_STORE, MOVED, MOVED_IN } from './barStore';

async function read(rel: string): Promise<string> {
  const fs = (await import(/* @vite-ignore */ 'node:fs' as string)) as { readFileSync: (p: string, e: string) => string; readdirSync: (p: string) => string[] };
  const cwd = (globalThis as { process?: { cwd: () => string } }).process?.cwd() ?? '.';
  return fs.readFileSync(`${cwd}/src/${rel}`, 'utf-8');
}
async function barFiles(): Promise<string[]> {
  const fs = (await import(/* @vite-ignore */ 'node:fs' as string)) as { readdirSync: (p: string) => string[] };
  const cwd = (globalThis as { process?: { cwd: () => string } }).process?.cwd() ?? '.';
  return ['views/BarView.tsx', ...fs.readdirSync(`${cwd}/src/views/bar`).filter((f) => f.endsWith('.tsx')).map((f) => `views/bar/${f}`)];
}

describe('the Bar screen\'s store values — each has its owner (6단계 걸음 1)', () => {
  it('every value read · set there is in the table', async () => {
    const fields = new Set([...(await read('store.ts')).matchAll(/^\s+([a-zA-Z]+)\??:/gm)].map((m) => m[1]));
    const used = new Set<string>();
    for (const f of await barFiles()) {
      const s = await read(f);
      for (const m of s.matchAll(/useUI\(\(s\) => s\.([a-zA-Z]+)/g)) used.add(m[1]);
      for (const m of s.matchAll(/useUI\.getState\(\)\.([a-zA-Z]+)/g)) used.add(m[1]);
      for (const m of s.matchAll(/set\(\{([^}]*)\}/g)) for (const k of m[1].matchAll(/([a-zA-Z]+)\s*(?::|,|$)/g)) used.add(k[1]);
    }
    const store = [...used].filter((k) => fields.has(k) && !['set', 'setPreset'].includes(k));
    expect(store.length).toBeGreaterThan(40);
    expect(store.filter((k) => !BAR_STORE[k]).sort()).toEqual([]);
  });
  it('the group\'s values are the pointer · the selection · the zoom; the windows\' and the kind\'s name their kinds', () => {
    expect(Object.entries(BAR_STORE).filter(([, v]) => v.owner === 'pointer').map(([k]) => k).sort()).toEqual(['hoverLayer', 'playLayer', 'playing']);
    expect(BAR_STORE.selectedLayer.owner).toBe('selection');
    expect(BAR_STORE.layerRange.owner).toBe('zoom');
    for (const [k, v] of Object.entries(BAR_STORE)) if (v.owner === 'window' || v.owner === 'kind') expect(v.of?.length, k).toBeGreaterThan(0);
  });
});

describe('the values moved to the window\'s host so far (6단계 걸음 1 나 ~ — one at a time)', () => {
  it('each is read through useBarUI — not the old store — in the files its windows reach (MOVED_IN)', async () => {
    for (const [f, keys] of Object.entries(MOVED_IN)) {
      const s = await read(f);
      for (const k of keys) {
        expect(MOVED, k).toContain(k);
        const reads = s.includes(`useBarUI('${k}')`), sets = new RegExp(`set\\(\\{[^}]*\\b${k}\\b`).test(s);
        expect(reads || sets, `${f} ${k} — read or set there`).toBe(true);
        expect(s.includes(`useUI((s) => s.${k})`), `${f} ${k}`).toBe(false); // (never the old store's read)
        expect(s.includes(`useUI.getState().${k}`), `${f} ${k} — read now`).toBe(false); // (nor the old store's value now — useBarNow)
        if (sets) { expect(s, `${f} ${k} — set through the host`).toContain('useBarSet()'); expect(s.includes('useUI((s) => s.set)'), `${f} — the old store's setter`).toBe(false); }
      }
    }
  });
});

describe('no moved value leaks from the old store into a 2판 window (review S6-5 §3)', () => {
  it('every rc8 file a 2판 body reaches (its imports, followed) reads no moved value from the old store — listed or not', async () => {
    const fs = (await import(/* @vite-ignore */ 'node:fs' as string)) as { readdirSync: (p: string) => string[] };
    const cwd = (globalThis as { process?: { cwd: () => string } }).process?.cwd() ?? '.';
    const bodies = fs.readdirSync(`${cwd}/src/baro`).filter((f) => /Body\.tsx$/.test(f)).map((f) => `baro/${f}`);
    const reached = new Set<string>(); const todo: string[] = [];
    for (const b of bodies) for (const m of (await read(b)).matchAll(/from '\.\.\/views\/bar\/([A-Za-z0-9]+)'/g)) todo.push(`views/bar/${m[1]}.tsx`);
    while (todo.length) {
      const f = todo.pop()!; if (reached.has(f)) continue; reached.add(f);
      for (const m of (await read(f)).matchAll(/from '\.\/([A-Za-z0-9]+)'/g)) { const g = `views/bar/${m[1]}.tsx`; if (fs.readdirSync(`${cwd}/src/views/bar`).includes(`${m[1]}.tsx`)) todo.push(g); }
    }
    expect(reached.size).toBeGreaterThan(5);
    const leaks: string[] = [];
    for (const f of reached) {
      const s = await read(f);
      if (/= useUI\(\);/.test(s)) leaks.push(`${f}: the whole old store (useUI())`);
      for (const k of MOVED) if (s.includes(`useUI((s) => s.${k})`) || s.includes(`useUI.getState().${k}`)) leaks.push(`${f}: ${k}`);
      // (also through a name: `const s = useUI.getState()` · `useUI.subscribe((s, p) =>` — then `s.preset` …)
      const names = [...s.matchAll(/const (\w+) = useUI\.getState\(\)/g), ...s.matchAll(/useUI\.subscribe\(\((\w+)/g)].map((m) => m[1]);
      for (const v of new Set(names)) for (const k of MOVED) if (new RegExp(`\\b${v}\\.${k}\\b`).test(s)) leaks.push(`${f}: ${v}.${k}`);
    }
    expect(leaks).toEqual([]);
  });
});
