// 5단계 차례 7 · 애니메이션 걸음 1: the options by whose — what it plays the window's, how it plays the kind's, the parity
// the group's (the FP run chart's one); each of rc8's session keys has its option; every option has a place and its words.
import { describe, expect, it } from 'vitest';
import { hasTerm } from '../core/terms';
import { ANIM_KEYS, ANIM_OPTIONS } from './animOptions';
import { FPRUN_OPTIONS } from './fprunOptions';
import './terms';

async function source(): Promise<string> {
  const fs = (await import(/* @vite-ignore */ 'node:fs' as string)) as { readFileSync: (p: string, e: string) => string };
  const cwd = (globalThis as { process?: { cwd: () => string } }).process?.cwd() ?? '.';
  return fs.readFileSync(`${cwd}/src/views/roll/AnimWindow.tsx`, 'utf-8');
}

describe('애니메이션 options (차례 7 · 애니메이션 걸음 1)', () => {
  it('by whose', () => {
    const by = Object.fromEntries(ANIM_OPTIONS.map((o) => [o.key, o.scope]));
    expect(Object.entries(by).filter(([, s]) => s === 'window').map(([k]) => k)).toEqual(['value', 'unit', 'ng', 'turnGhost', 'turnSide']); // (U-202: '돌려 보기' is the group's — the shadow the window's)
    expect(by.parity).toBe('group');
    expect(ANIM_OPTIONS.find((o) => o.key === 'parity')).toBe(FPRUN_OPTIONS.find((o) => o.key === 'parity'));
    expect(Object.values(by).filter((s) => s === 'kind')).toHaveLength(15); // (검토 S8-10 §2-1: + safe — 안전 모드(CPU))
  });
  it("every rc8 session key (useWinOpt('roll', 'anim.*') — useSessionState in the old frame) has its option — and only those", async () => {
    const keys = [...(await source()).matchAll(/useWinOpt(?:<[^>]+>)?\('roll', '(anim\.[A-Za-z]+)'/g)].map((m) => m[1]);
    expect(keys.length).toBe(20); // (17 of rc8 + U-202's anim.turnGhost + S7-190b ④'s anim.turnSide + S8-10 §2-1's anim.safe)
    expect([...keys].sort()).toEqual(Object.keys(ANIM_KEYS).sort());
    const opts = new Set(ANIM_OPTIONS.map((o) => o.key));
    for (const k of keys) expect(opts.has(ANIM_KEYS[k]), k).toBe(true);
  });
  it('every option has a place beside the ribbon and its words', () => {
    for (const o of ANIM_OPTIONS) {
      const p = o.place ?? {};
      expect(!!(p.tools || p.menu || p.detail), o.key).toBe(true);
      expect(hasTerm(o.term), o.term).toBe(true);
      for (const x of o.values ?? []) expect(hasTerm(x.term), x.term).toBe(true);
    }
  });
});
