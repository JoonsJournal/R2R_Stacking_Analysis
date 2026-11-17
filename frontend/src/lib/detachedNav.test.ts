// RC6 10.1 조작 13: the separate windows' code never changes the address itself — every "go to …" passes openInMain.
import { describe, expect, it } from 'vitest';

// the sources as text (vite's raw import: no node types in the app's TypeScript)
const files = import.meta.glob(['../views/roll/FprunDetached.tsx', '../views/bar/FpDetached.tsx', '../views/roll/RollFpRun.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const src = (p: string) => files[`../${p}`];

describe('separate windows: no own navigation', () => {
  it('FprunDetached and FpDetached have no navigate / location / link', () => {
    for (const f of ['views/roll/FprunDetached.tsx', 'views/bar/FpDetached.tsx']) {
      const s = src(f);
      expect(s, f).not.toMatch(/useNavigate|useAppNav|\bnav\(|location\.(href|assign|replace)|<Link\b|href=/);
    }
  });
  it('RollFpRun goes to another screen only through go() (openInMain in the separate window)', () => {
    const s = src('views/roll/RollFpRun.tsx');
    const calls = [...s.matchAll(/\bnav\(/g)].length;
    expect(calls).toBe(1); // the one in go(): the main window's own navigation
    expect(s).toMatch(/if \(!detached\) \{.*nav\(h\)/);
    expect(s).toMatch(/openInMain\(h, chainUids\)/);
  });
});
