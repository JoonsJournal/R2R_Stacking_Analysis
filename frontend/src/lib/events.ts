// ④ 사건 (PLAN B2): the layers to step through with [ ] and to tick on the slider — steps and kinks (spikes left out).
import type { BarSegments } from '../api';

export function eventLayers(s: BarSegments | null | undefined): number[] {
  return [...new Set((s?.events ?? []).filter((e) => e.kind !== 'spike').map((e) => e.layer))].sort((a, b) => a - b);
}
