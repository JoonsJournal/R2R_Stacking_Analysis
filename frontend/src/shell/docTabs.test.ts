import { describe, expect, it } from 'vitest';
import { closeTab, moveTab, onAddress, pinRollTab, screenOf, tabTitle } from './docTabs';

const E = { tabs: [], active: null };
describe('document tabs (V070_06 2.1)', () => {
  it('a screen\'s address goes to its tab: the active one, else the latest of that screen, else a new tab', () => {
    let s = onAddress(E, '/roll/EQ1?dataset=d');
    expect(s.tabs).toHaveLength(1);
    s = onAddress(s, '/roll/EQ1?dataset=d&tab=trend'); // same screen: same tab
    expect(s.tabs).toHaveLength(1);
    expect(s.tabs[0].url).toContain('tab=trend');
    s = onAddress(s, '/bar/u/EQ1%7CM%7Ct%7CBar3%7CS1?dataset=d');
    expect(s.tabs).toHaveLength(2);
    const bar = s.active;
    s = onAddress(s, '/roll/EQ2?dataset=d'); // back to ③: its tab (not a new one)
    expect(s.tabs).toHaveLength(2);
    expect(s.tabs[0].url).toContain('/roll/EQ2');
    expect(s.active).toBe(s.tabs[0].id);
    expect(s.active).not.toBe(bar);
  });
  it('a fresh copy is a new tab; detached windows are no tabs', () => {
    let s = onAddress(E, '/cause?eq=EQ1');
    s = onAddress(s, '/cause?eq=EQ1', true);
    expect(s.tabs).toHaveLength(2);
    expect(onAddress(s, '/roll-fp?eq=EQ1')).toBe(s);
    expect(screenOf('/roll-chart?kind=trend')).toBeNull();
  });
  it('closing the active tab goes to its neighbour; the last tab stays', () => {
    let s = onAddress(E, '/data');
    s = onAddress(s, '/equipment');
    s = onAddress(s, '/cause');
    const r = closeTab(s, s.active!);
    expect(r.go).toBe('/equipment');
    expect(r.state.tabs).toHaveLength(2);
    const one = onAddress(E, '/data');
    expect(closeTab(one, one.active!).go).toBeNull();
    expect(moveTab(s, s.tabs[2].id, 0).tabs.map((t) => t.url)).toEqual(['/cause', '/data', '/equipment']);
  });
  it('B-11: a roll address without tab= is written with the tab it shows', () => {
    expect(pinRollTab('/roll/EQ1?dataset=d', 'datum')).toBe('/roll/EQ1?dataset=d&tab=datum');
    expect(pinRollTab('/roll/EQ1', null)).toBe('/roll/EQ1?tab=fprun');
    expect(pinRollTab('/roll/EQ1?tab=trend', 'datum')).toBe('/roll/EQ1?tab=trend');
    expect(pinRollTab('/bar/EQ1/2', 'datum')).toBe('/bar/EQ1/2');
  });
  it('titles: 분석 이름 · 대상', () => {
    expect(tabTitle('/roll/EQ017?tab=datum')).toEqual({ name: 'Datum 추세', target: 'EQ017' });
    expect(tabTitle('/roll/EQ017', 'layers').name).toBe('층 히트맵');
    expect(tabTitle('/bar/u/EQ017%7C10B105%7Ct%7CBar22%7CS1')).toEqual({ name: '3D 보기', target: 'EQ017 · Bar 22' });
    expect(tabTitle('/equipment?view=compare').name).toBe('설비 비교');
    expect(tabTitle('/cause?eq=EQ9').target).toBe('EQ9');
  });
});
