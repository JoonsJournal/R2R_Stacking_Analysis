// The app's one list of window kinds (ARCH_05 6.1 — fixed, checked at once). Stage 4 step 2 ①: the first kind only,
// its body comes with the first model window (step 4 — ARCH_05 6.9, seven steps). Until then a window of it shows
// the frame's own words (the resolve's answer) — never an empty box.
import { defineKinds } from '../core/windows/kind';
import './terms';

export const KINDS = defineKinds([
  {
    id: 'fprun',
    term: 'baro.kind.fprun',
    icon: 'a-fprun',
    unit: 'baro-unit-roll',
    takes: { unit: 'roll', way: 'concat', fit: 'up', max: 20, over: 'refuse' },
    options: [],
    Body: () => null,
    min: { w: 420, h: 280 },
  },
]);
