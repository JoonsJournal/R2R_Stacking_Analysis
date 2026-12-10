// 검토 S7-163d B: a canvas given back by the browser ('contextrestored') · the page shown again → the canvas epoch moves (drawings
// read it in their effect lists and draw again).
import { describe, expect, it } from 'vitest';
import { canvasEpoch, canvasLost, keepCanvas, shownAgain } from './canvasKeep';

describe('canvasKeep', () => {
  it('a lost and given-back canvas · the page shown again move the epoch', () => {
    const c = new EventTarget(), g = new EventTarget();
    keepCanvas(c); keepCanvas(g, true);
    const e0 = canvasEpoch(), l0 = canvasLost();
    c.dispatchEvent(new Event('contextlost')); c.dispatchEvent(new Event('contextrestored'));
    expect([canvasLost(), canvasEpoch()]).toEqual([l0 + 1, e0 + 1]);
    g.dispatchEvent(new Event('webglcontextlost')); g.dispatchEvent(new Event('webglcontextrestored'));
    expect([canvasLost(), canvasEpoch()]).toEqual([l0 + 2, e0 + 2]);
    shownAgain(); expect(canvasEpoch()).toBe(e0 + 3);
    shownAgain(); expect(canvasEpoch()).toBe(e0 + 3); // (at most once a second)
  });
});
