import { describe, expect, it } from 'vitest';
import { ICON_NAMES } from '../icons/Icon';
import { cmdState, COMMANDS, RIBBON, ribbonTabFor, type CmdCtx } from './commands';

const ctx = (path: string, q = ''): CmdCtx => ({ path, sp: new URLSearchParams(q), ds: 'x', screen: () => undefined, screenHref: (t) => t,
  go: () => undefined, setParams: () => undefined, panel: () => undefined });

describe('the command list and the ribbon (V070_04)', () => {
  it('ten tabs in the agreed order (U-40)', () => {
    expect(RIBBON.map((t) => t.label)).toEqual(['파일', '홈', '설비 분석', '롤 분석', 'Bar 분석', '원인 분석', '모니터링', '도구', '보기', '도움말']);
    expect(RIBBON.find((t) => t.label === '모니터링')?.soon).toMatch(/다음 판/);
  });
  it('every ribbon button is a command with a known icon', () => {
    for (const t of RIBBON) for (const g of t.groups) for (const it of g.items) for (const id of [it].flat()) {
      expect(COMMANDS[id], id).toBeDefined();
      expect(ICON_NAMES, id).toContain(COMMANDS[id].icon);
    }
  });
  it('every command can act or says why not: run, an offering screen, or "later"', () => {
    for (const c of Object.values(COMMANDS)) expect(!!(c.run || c.later || c.screen || c.off), c.id).toBe(true);
  });
  it('a command no screen offers says why, on and off its screen', () => {
    expect(cmdState(COMMANDS['bar.3d'], ctx('/bar/u/x')).off).toMatch(/Bar 분석 화면/);
    expect(cmdState(COMMANDS['bar.3d'], ctx('/roll/EQ1')).off).toBeNull(); // goes there first, then runs
    expect(cmdState(COMMANDS['ws.save'], ctx('/roll/EQ1')).off).toMatch(/시연 뒤/);
  });
  it('roll tab buttons are pressed by ?tab= (fprun when none)', () => {
    expect(cmdState(COMMANDS['roll.fprun'], ctx('/roll/EQ1')).on).toBe(true);
    expect(cmdState(COMMANDS['roll.trend'], ctx('/roll/EQ1', 'tab=trend')).on).toBe(true);
    expect(cmdState(COMMANDS['roll.trend'], ctx('/equipment', 'tab=trend')).on).toBe(false);
  });
  it('the ribbon tab of a screen', () => {
    expect(['/equipment', '/roll/E', '/bar/u/x', '/cause', '/data'].map(ribbonTabFor)).toEqual(['eq', 'ro', 'ba', 'ca', 'home']);
  });
});
