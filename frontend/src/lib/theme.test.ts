// Review S5-33 §4 (가): rc8's theme() (its drawings' neutrals · colour stops) knows the 2판 frame's dark theme; the old frame
// stays light whatever is set (rc8's picture), its new shell as before.
import { afterEach, describe, expect, it } from 'vitest';
import { divStops, DIV_STOPS, DIV_STOPS_DARK } from './palette';
import { ink, theme } from './theme';

// (no DOM here: theme() reads only the root's data set — a stand-in root)
const root = { dataset: {} as Record<string, string | undefined> };
(globalThis as unknown as { document: unknown }).document = { documentElement: root };
const set = (shell: string, th: string) => { root.dataset.shell = shell; root.dataset.theme = th; };

describe('theme() — whose frame', () => {
  afterEach(() => { delete root.dataset.shell; delete root.dataset.theme; });
  it('the 2판 frame (shell v07): its dark theme is dark — neutrals · stops follow', () => {
    set('v07', 'dark');
    expect(theme()).toBe('dark');
    expect(ink('#FFFFFF')).not.toBe('#FFFFFF');
    expect(divStops()).toEqual(DIV_STOPS_DARK);
    set('v07', 'light');
    expect([theme(), divStops()]).toEqual(['light', DIV_STOPS]);
  });
  it("the dark diverging ramp: saturated ends, a middle darker than the old one (review S6-20 §3 ①)", () => {
    const lum = (h: string) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    expect(DIV_STOPS_DARK).toEqual(['#3B82F6', '#3A4258', '#EF4444']);
    expect(lum(DIV_STOPS_DARK[1])).toBeLessThan(lum('#4A5570'));
  });
  it('the old frame stays light (rc8) · its new shell as before', () => {
    set('old', 'dark');
    expect(theme()).toBe('light');
    set('new', 'dark');
    expect(theme()).toBe('dark');
  });
});
