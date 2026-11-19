// K6: one list of marks per bar — grade changes, events, one ◆ per decisive layer, the stops for [ ] and the slider.
import { describe, expect, it } from 'vitest';
import type { BarSegments, DecisiveLayer } from '../api';
import { decisiveMarks, eventMarks, stopLayers } from './marks';

const segs = { segments: [], events: [
  { layer: 41, kind: 'kink', signal: 'tilt_md', size: 1, t: 5, comp_change: {}, cam_change: [], pattern: 'translation', pattern_cam: null },
  { layer: 70, kind: 'spike', signal: 'tilt_md', size: 1, t: 5, comp_change: {}, cam_change: [], pattern: 'mixed', pattern_cam: null },
  { layer: 91, kind: 'step', signal: 'scale', size: 1, t: 5, comp_change: {}, cam_change: [], pattern: 'single_cam', pattern_cam: 'FP2' },
] } as unknown as BarSegments;
const dec: DecisiveLayer[] = [{ layer: 19, kind: 'overlap', side: 'CD+' }, { layer: 19, kind: 'bow', influence: 3 }, { layer: 91, kind: 'margin', drop_pp: 1 }];

describe('marks', () => {
  it('events keep their kind, one ◆ per decisive layer with every reason, stops = events (no spikes) ∪ decisive', () => {
    const ev = eventMarks(segs);
    expect(ev.map((m) => m.kind)).toEqual(['kink', 'spike', 'step']);
    expect(ev[2].title).toContain('FP2');
    const d = decisiveMarks(dec);
    expect(d.map((m) => m.layer)).toEqual([19, 91]);
    expect(d[0].title).toContain('교집합 변 CD+');
    expect(d[0].title).toContain('휨 영향 상위');
    expect(stopLayers([...ev, ...d])).toEqual([19, 41, 91]);
  });
});
