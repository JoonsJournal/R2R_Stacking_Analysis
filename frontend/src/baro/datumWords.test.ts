// 5단계 차례 6 걸음 13: Datum 추세 says rc8's words through term keys in a 2판 window — every key it asks for is a term,
// and the term says what rc8 said (the old frame keeps the literal; the two frames read the same).
import { describe, expect, it } from 'vitest';
import { hasTerm, t } from '../core/terms';
import './terms';

async function source(): Promise<string> {
  const fs = (await import(/* @vite-ignore */ 'node:fs' as string)) as { readFileSync: (p: string, e: string) => string };
  const cwd = (globalThis as { process?: { cwd: () => string } }).process?.cwd() ?? '.';
  return fs.readFileSync(`${cwd}/src/views/roll/RollDatum.tsx`, 'utf-8');
}

describe('Datum 추세 words (차례 6 걸음 13)', () => {
  it('every plain wd() key is a term that says the literal rc8 said', async () => {
    const src = await source();
    const plain = [...src.matchAll(/w[dn]\('(baro\.dt\.[A-Za-z.]+)', \{\}, '([^']*)'\)/g)];
    expect(plain.length).toBeGreaterThanOrEqual(18);
    for (const [, key, old] of plain) expect(t(key), key).toBe(old);
  });
  it('the keys with slots and the rows\' names are terms', async () => {
    const src = await source();
    const slotted = [...src.matchAll(/w[dn]\('(baro\.dt\.[A-Za-z.]+)', \{ [^}]+\}/g)].map((m) => m[1]);
    const decl = (name: string) => [...(new RegExp(`const ${name}[^=]*= \\[([\\s\\S]*?)\\];`).exec(src)?.[1] ?? '').matchAll(/\['(\w+)', '/g)].map((m) => m[1]);
    const charts = decl('CHARTS').map((k) => `baro.dt.chart.${k}`), qual = decl('QUAL').map((k) => `baro.dt.q.${k}`);
    expect([slotted.length >= 4, charts.length, qual.length]).toEqual([true, 8, 4]);
    for (const k of [...slotted, ...charts, ...qual]) expect(hasTerm(k), k).toBe(true);
  });
});
