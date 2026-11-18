// S3 (common 1.6): ③ / ④ follow the bar seen last — same bar, another bar or roll of the same equipment, another
// equipment (with the notice and the way back), following off.
import { describe, expect, it } from 'vitest';
import { barWithTarget, rollWithTarget, type Target } from './viewState';

const saved = '/roll/EQA?product=P1&metric=Tilt&tab=chain&rolls=R1&only=R1,R2&dataset=d';
const t = (over: Partial<Target>): Target => ({ dataset: 'd', equip: 'EQA', product: 'P1', roll: 'R1', uid: 'u1', label: 'Bar3', ...over });

describe('rollWithTarget', () => {
  it('the same equipment: settings kept, the bar outlined, another roll selected and kept in the shown rows', () => {
    const a = rollWithTarget(saved, t({}), true);
    expect(a.notice).toBeNull();
    const q = new URLSearchParams(a.to!.split('?')[1]);
    expect([q.get('metric'), q.get('tab'), q.get('rolls'), q.get('sel')]).toEqual(['Tilt', 'chain', 'R1', 'u1']);
    const b = new URLSearchParams(rollWithTarget(saved, t({ roll: 'R7', uid: 'u9' }), true).to!.split('?')[1]);
    expect([b.get('rolls'), b.get('only'), b.get('sel')]).toEqual(['R7', 'R1,R2,R7', 'u9']);
  });
  it('another equipment: that equipment with the same settings, and a notice with the way back', () => {
    const r = rollWithTarget(saved, t({ equip: 'EQB', product: 'P2', roll: 'R5@2026', uid: 'v1', label: 'Bar5' }), true);
    expect(r.to!.startsWith('/roll/EQB?')).toBe(true);
    const q = new URLSearchParams(r.to!.split('?')[1]);
    expect([q.get('product'), q.get('metric'), q.get('tab'), q.get('rolls'), q.get('only'), q.get('sel')]).toEqual(['P2', 'Tilt', 'chain', 'R5@2026', null, 'v1']);
    expect(r.notice).toEqual({ to: 'EQB · R5 · Bar5', from: 'EQA', back: saved });
  });
  it('following off, or nothing looked at: the screen as it was left', () => {
    expect(rollWithTarget(saved, t({ equip: 'EQB' }), false)).toEqual({ to: saved, notice: null });
    expect(rollWithTarget(saved, null, true)).toEqual({ to: saved, notice: null });
  });
});

describe('barWithTarget', () => {
  it('④ opens the target bar with its own settings (not the old layer)', () => {
    expect(barWithTarget('/bar/u/u1?view=front&layer=30&dataset=d', t({ uid: 'u2' }), true)).toBe('/bar/u/u2?view=front&dataset=d');
    expect(barWithTarget('/bar/u/u2?layer=30', t({ uid: 'u2' }), true)).toBe('/bar/u/u2?layer=30');
    expect(barWithTarget('/bar/u/u1?layer=30', t({ uid: 'u2' }), false)).toBe('/bar/u/u1?layer=30');
  });
});
