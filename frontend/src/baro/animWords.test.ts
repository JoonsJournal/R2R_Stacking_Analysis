// 5단계 차례 7 · 애니메이션 걸음 6: the words a 2판 window shows come through term keys — every key AnimWindow asks for
// is a term, and a plain one says what rc8 said (the old frame keeps the literal · its nodes; the two frames read the same).
import { describe, expect, it } from 'vitest';
import { hasTerm, t } from '../core/terms';
import './terms';

async function source(): Promise<string> {
  const fs = (await import(/* @vite-ignore */ 'node:fs' as string)) as { readFileSync: (p: string, e: string) => string };
  const cwd = (globalThis as { process?: { cwd: () => string } }).process?.cwd() ?? '.';
  return fs.readFileSync(`${cwd}/src/views/roll/AnimWindow.tsx`, 'utf-8');
}

describe('애니메이션 words (차례 7 · 애니메이션 걸음 6)', () => {
  it('every plain key says the literal rc8 said', async () => {
    const plain = [...(await source()).matchAll(/w[dn]\('(baro\.an\.[A-Za-z]+)', \{\}, (?:'([^']*)'|"([^"]*)")\)/g)];
    expect(plain.length).toBeGreaterThanOrEqual(35);
    // (검토 S7-57b §1-3 · L11: the step marks differ from 재생's ▶ in a 2판 window on purpose — named, not hidden)
    const OWN: Record<string, string> = { 'baro.an.prevSym': '◀❙', 'baro.an.nextSym': '❙▶' };
    for (const [, key, a, b] of plain) expect(t(key), key).toBe(OWN[key] ?? a ?? b);
  });
  it('the keys with slots are terms', async () => {
    const slotted = [...(await source()).matchAll(/w[dn]\('(baro\.an\.[A-Za-z]+)', \{ [^}]+\}/g)].map((m) => m[1]);
    expect(slotted.length).toBeGreaterThanOrEqual(4);
    for (const k of slotted) expect(hasTerm(k), k).toBe(true);
  });
});
