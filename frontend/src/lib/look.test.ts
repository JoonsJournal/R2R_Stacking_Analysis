// RC8 묶음 A (U-8): the menu opens ③ ④ ⑤ on the set looked at — one set for every screen.
import { describe, expect, it } from 'vitest';
import { barWithLook, causeWithLook, rollWithLook, type Look } from './viewState';

const L: Look = { eq: 'EQ001', product: 'CM03', rolls: ['R1@a', 'R2@b'], uid: 'EQ001|CM03|t|Bar11|S1', layer: 202 };

describe('the set looked at', () => {
  it('③: the chosen rolls and bar, the saved tab kept', () => {
    const r = rollWithLook('/roll/EQ001?product=CM03&rolls=R1%40a%2CR2%40b%2CR3%40c&tab=fprun&sel=x', { ...L, rolls: ['R1@a'] });
    const q = new URLSearchParams(r.to!.split('?')[1]);
    expect(r.to!.startsWith('/roll/EQ001?')).toBe(true);
    expect(q.get('rolls')).toBe('R1@a'); // (⑤ made it one roll: ③ shows one — the company's B2)
    expect(q.get('sel')).toBe(L.uid);
    expect(q.get('tab')).toBe('fprun');
    expect(r.notice).toBeNull();
  });
  it('③: another equipment — its own address, a notice back', () => {
    const r = rollWithLook('/roll/EQ009?product=CM01&rolls=R9&tab=trend', L);
    const q = new URLSearchParams(r.to!.split('?')[1]);
    expect(r.to!.startsWith('/roll/EQ001?')).toBe(true);
    expect(q.get('product')).toBe('CM03');
    expect(q.get('rolls')).toBe('R1@a,R2@b');
    expect(q.get('tab')).toBe('trend');
    expect(r.notice?.from).toBe('EQ009');
  });
  it('④: the looked-at bar and layer, not its last bar (B15)', () => {
    expect(barWithLook('/bar/EQ001/1?coord=rel', L)).toBe(`/bar/u/${encodeURIComponent(L.uid!)}?coord=rel&layer=202`);
    expect(barWithLook('/bar/EQ001/1', { ...L, uid: null })).toBe('/bar/EQ001/1');
  });
  it('⑤: the equipment and the rolls in its address (rc6 #23)', () => {
    const to = causeWithLook('/cause?eq=EQ009&rolls=R9&exclude=x', L)!;
    const q = new URLSearchParams(to.split('?')[1]);
    expect(q.get('eq')).toBe('EQ001');
    expect(q.get('rolls')).toBe('R1@a,R2@b');
    expect(q.get('exclude')).toBeNull();
  });
  it('nothing looked at: the saved addresses', () => {
    expect(rollWithLook('/roll/EQ1?x=1', null).to).toBe('/roll/EQ1?x=1');
    expect(causeWithLook(null, null)).toBeNull();
  });
});
