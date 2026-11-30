import { describe, expect, it } from 'vitest';
import labelsUi from '../../../../backend/app/labels_ui.json';
import { BONES, boneOf } from './bones';

// 7단계 차례 4 걸음 4: every hypothesis of the dictionary (backend labels_ui.json hyp_*) sits on exactly one middle bone.
describe('the fishbone bones', () => {
  it('36 hypotheses · each on one bone · the side matches the id (R roll · E equip · M camera)', () => {
    const labels = labelsUi as unknown as Record<string, unknown> & { ko?: Record<string, unknown> };
    const dict = labels.ko ?? labels;
    const ids = Object.keys(dict).filter((k) => k.startsWith('hyp_')).map((k) => k.slice(4));
    const placed = BONES.flatMap((b) => b.hyps);
    expect(ids.length).toBe(36);
    expect([...placed].sort()).toEqual([...ids].sort());
    expect(new Set(placed).size).toBe(placed.length);
    for (const b of BONES) for (const h of b.hyps) expect({ R: 'roll', E: 'equip', M: 'camera' }[h[0]]).toBe(b.side);
    expect(boneOf('X9').side).toBe('other');
  });
});
