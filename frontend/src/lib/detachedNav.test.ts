// RC6 10.1 조작 13: the separate windows' code never changes the address itself — every "go to …" passes openInMain.
import { describe, expect, it } from 'vitest';

// the sources as text (vite's raw import: no node types in the app's TypeScript)
const files = import.meta.glob(['../views/roll/AnimWindow.tsx', '../views/roll/FprunDetached.tsx', '../views/roll/ChartDetached.tsx', './chartWindow.ts', '../views/bar/FpDetached.tsx', './nav.ts', '../views/roll/RollFpRun.tsx', '../views/bar/FpWindow.tsx', '../components/ChartTools.tsx', '../components/ChartWindow.tsx', '../lib/winLink.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const src = (p: string) => files[`../${p}`];

describe('separate windows: no own navigation', () => {
  it('조작 12 · 13: FprunDetached and FpDetached have no navigate / location / link', () => {
    for (const f of ['views/roll/FprunDetached.tsx', 'views/roll/ChartDetached.tsx', 'views/bar/FpDetached.tsx', 'views/roll/AnimWindow.tsx']) { // (+ ANIMATION 10.1 #22)
      const s = src(f);
      expect(s, f).not.toMatch(/useNavigate|useAppNav|\bnav\(|location\.(href|assign|replace)|<Link\b|href=/);
    }
  });
  it('검토 R1-2: no code a separate window runs sets its own address (downloads go through lib/download)', () => {
    for (const [f, s] of Object.entries(files)) {
      expect(s, f).not.toMatch(/location\.href\s*=(?!=)|location\.(assign|replace)\(|window\.open\([^)]*xlsx/);
      expect(s, f).not.toMatch(/<a\b[^>]*\bhref=\{api\./); // (a link to a server file: an error answer would replace the page)
    }
  });
  it('MULTIWINDOW 1 (P35): useAppNav on a separate window\'s page asks the main window (openInMain), never its own router', () => {
    const s = files['./nav.ts'];
    expect(s).toMatch(/isDetachedPath\(\) \? void openInMain\(/);
  });
  it('RollFpRun goes to another screen only through go() (openInMain in the separate window)', () => {
    const s = src('views/roll/RollFpRun.tsx');
    const calls = [...s.matchAll(/\bnav\(/g)].length;
    expect(calls).toBe(1); // the one in go(): the main window's own navigation
    // (v0.7 step 6: through the window's adapter — lib/winLink; the old frame's adapter is the same openInMain · nav)
    expect(s).toMatch(/if \(!detached \|\| !main\) \{.*\.nav\(h\)/);
    expect(s).toMatch(/main\.open\(h, chainUids\)/);
    const link = files['./winLink.ts'] ?? files['../lib/winLink.ts'];
    expect(link).toMatch(/main: \{ follow: followInMain, open: openInMain \}/);
    expect(link).toMatch(/nav: \(to\) => nav\(to\)/);
  });
});
