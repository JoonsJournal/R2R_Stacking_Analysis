import { afterEach, describe, expect, it, vi } from 'vitest';
import { setAppSettings, type AppSettings } from './appSettings';
import { hintLine, keyName, toolTip, wheelZooms, zoomHeld } from './interaction';

const base = { roll_gap_minutes_db: 65, roll_in_progress_minutes: 20, datum_n: 20, t_min: 3, t_weak: 2, labels: {}, metrics: {}, layers: {} } as AppSettings;

function on(platform: string, zoom_key: 'auto' | 'ctrl' | 'meta' = 'auto') {
  vi.stubGlobal('navigator', { platform });
  setAppSettings({ ...base, interaction: { zoom_key } });
}
afterEach(() => vi.unstubAllGlobals());

describe('the zoom key (RC5 2.1)', () => {
  it('Mac ⌘, Windows Ctrl — in the tooltips and the hint line too', () => {
    on('MacIntel');
    expect(keyName()).toBe('⌘');
    expect(toolTip('zoom', '확대·축소', '')).toContain('⌘+휠');
    expect(hintLine()).toContain('⌘+휠');
    on('Win32');
    expect(keyName()).toBe('Ctrl');
    expect(hintLine({ main: 'layer' })).toContain('Ctrl+휠');
  });
  it('the setting wins over the computer', () => {
    on('MacIntel', 'ctrl');
    expect(keyName()).toBe('Ctrl');
  });
  it('a ctrlKey wheel zooms even when the key is ⌘ (a trackpad pinch); a Ctrl click is not the zoom key on a Mac', () => {
    on('MacIntel');
    expect(wheelZooms({ ctrlKey: true, metaKey: false })).toBe(true);
    expect(wheelZooms({ ctrlKey: false, metaKey: true })).toBe(true);
    expect(zoomHeld({ ctrlKey: true, metaKey: false })).toBe(false);
    on('Win32');
    expect(zoomHeld({ ctrlKey: false, metaKey: true })).toBe(false);
    expect(wheelZooms({ ctrlKey: false, metaKey: false })).toBe(false);
  });
});
