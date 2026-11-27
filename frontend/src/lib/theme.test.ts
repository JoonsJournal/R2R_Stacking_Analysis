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
  it('the old frame stays light (rc8) · its new shell as before', () => {
    set('old', 'dark');
    expect(theme()).toBe('light');
    set('new', 'dark');
    expect(theme()).toBe('dark');
  });
});
