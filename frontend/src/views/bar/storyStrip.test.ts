import { describe, expect, it } from 'vitest';
import { layerX, storyLanes } from './storyStrip';

describe('storyStrip (rc10 #30)', () => {
  it('a lane per metric, in the first order · never empty', () => {
    expect(storyLanes([{ metric: 'tx' }, { metric: 'ty' }, { metric: 'tx' }])).toEqual(['tx', 'ty']);
    expect(storyLanes([])).toEqual(['']);
  });
  it('a layer on the strip, clamped · one layer in the middle', () => {
    expect(layerX(1, 1, 101, 10, 200)).toBe(10);
    expect(layerX(51, 1, 101, 10, 200)).toBe(110);
    expect(layerX(500, 1, 101, 10, 200)).toBe(210);
    expect(layerX(7, 7, 7, 10, 200)).toBe(110);
  });
});
