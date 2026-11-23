// The app's one list of window kinds (ARCH_05 6.1 — fixed, checked at once). Stage 4 step 2 ①: the first kind only,
// its body comes with the first model window (step 4 — ARCH_05 6.9, seven steps). Until then a window of it shows
// the frame's own words (the resolve's answer) — never an empty box.
import { FPRUN_OPTIONS } from './fprunOptions';
import { Icon } from '../core/frame';
import { t } from '../core/terms';
import { defineKinds, type BodyProps } from '../core/windows/kind';
import './terms';

/** Until the first model window (step 4): the window says what it has, never an empty box. */
function NotYet({ resolved }: BodyProps) {
  return <div className="core-say" data-testid="fprun-not-yet"><span className="core-say-line1"><Icon name="s-info" size={20} />{t('baro.fprun.notYet', { n: resolved.n.units })}</span></div>;
}

export const KINDS = defineKinds([
  {
    id: 'fprun',
    term: 'baro.kind.fprun',
    icon: 'a-fprun',
    // also on the 롤 분석 tab, first in 층 흐름 — where the 1판's button was (review S4-22)
    ribbon: [{ tab: 'tab.roll', group: 'baro.g.flow', big: true }],
    unit: 'baro-unit-roll',
    // (ARCH_07 6.3 M1: bars → their roll + the bars marked · an equipment or model → its rolls · one model's rolls only —
    // U-49 · at most 20 rolls, more refused · in the tree's order)
    takes: { unit: 'roll', way: 'concat', fit: 'both', mark: ['bar'], part: 'both', picks: ['roll', 'bar'], max: 20, over: 'refuse', same: ['product'], mixed: 'refuse', order: 'tree' },
    words: { mixed: 'baro.fprun.mixed' },
    options: FPRUN_OPTIONS, // (UI_05 1장 — stage 4 step 3)
    Body: NotYet,
    min: { w: 420, h: 280 },
  },
]);
