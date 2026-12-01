import { describe, expect, it } from 'vitest';
import { detailTabsOf } from '../windows/kind';
import { detailSlot, setDetailSlot } from './detailSlots';
import { ref } from '../testkit/process';

describe('a kind fills the detail pane tabs (NOTE_1201b §2)', () => {
  it('the tabs a kind gives — none: the frame as before', () => {
    const part = () => null;
    expect(detailTabsOf(undefined)).toEqual([]);
    expect(detailTabsOf({})).toEqual([]);
    expect(detailTabsOf({ detail: { result: part, target: part } })).toEqual(['target', 'result']);
  });
  it('one node a tab: set · replaced · gone', () => {
    const a = { id: ref('item', 'A1').id } as unknown as HTMLElement, b = { id: ref('item', 'B1').id } as unknown as HTMLElement; // (the invented process's names — L-4)
    setDetailSlot('result', a); expect(detailSlot('result')).toBe(a);
    setDetailSlot('result', b); expect(detailSlot('result')).toBe(b);
    setDetailSlot('result', null); expect(detailSlot('result')).toBeNull();
  });
});
