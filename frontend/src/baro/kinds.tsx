// The app's one list of window kinds (ARCH_05 6.1 — fixed, checked at once). Stage 4 step 2 ①: the first kind only;
// its body — rc8's chart given its rolls · options · view from outside — from 차례 4 걸음 4 (baro/fprunBody).
import { FprunBody } from './fprunBody';
import { FpchartBody } from './fpchartBody';
import { FPRUN_COMMANDS, FPRUN_MAP } from './fprunCommands';
import { rollsOf } from './fprunRolls';
import { FPRUN_OPTIONS } from './fprunOptions';
import { FPCHART_OPTIONS } from './fpchartOptions';
import { FPCHART_COMMANDS } from './fpchartCommands';
import { defineKinds } from '../core/windows/kind';
import { t } from '../core/terms';
import { toLegacy } from './legacy/bridge';
import { baroTree } from './treeRef';
import './terms';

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
    commands: FPRUN_COMMANDS, // (step 9 — its buttons and menu rows; its options are commands by themselves)
    map: FPRUN_MAP, // (step 12 — what the chart does besides the frame's map: its [?])
    keep: (r) => { const x = rollsOf(r); return [x.dataset, x.eq, x.product, ...x.rolls].join('|'); }, // (step 12: the zoom is the rolls' — other rolls look at the whole)
    keepKeys: ['zoom'], // (차례 5 걸음 6: the choice names its bar — the group's other kinds read it: the FP 차트)
    done: true, // (step 15 — 켬: the first exemplar's seven steps and more are done; it opens here in every build)
    Body: FprunBody, // (step 4 — rc8's chart, given its rolls · options · view from outside)
    min: { w: 420, h: 280 },
  },
  {
    // 차례 5 — the second exemplar, steps 1 ~ 3 (V070_13c I · ARCH_요약 3장): ④'s FP 차트 — one camera of one bar. Off,
    // its place kept and why said (U-46), until its body comes (step 4); the old frame's FP 창 opens as before meanwhile.
    id: 'fpchart',
    term: 'baro.kind.fpchart',
    one: 'baro.kind.fpchart.one',
    icon: 'a-fp',
    ribbon: [{ tab: 'tab.bar', group: 'baro.g.cam', big: true }],
    unit: 'baro-unit-bar',
    // (one bar at a time — a roll or more bars chosen: their bars, the current one drawn, "i / n" by the frame and
    //  PageUp · PageDown to the next — UI_02 B-21; the camera is an option of the window)
    takes: { unit: 'bar', way: 'page', fit: 'down', picks: ['bar'], max: 1, over: 'page', order: 'tree' },
    options: FPCHART_OPTIONS,
    commands: FPCHART_COMMANDS, // (차례 1 걸음 9 — rc8's tool row's buttons that are not options)
    carry: ['value'], // (U-27: opened from the FP 연속 차트 — or another FP 차트 — the value kind looked at goes on)
    // (not done — steps 0 ~ 6: a build given out sends it to the old frame's Bar screen, the bars chosen — ARCH_07 6.2)
    toOld: (c) => { const tree = baroTree(); if (tree) toLegacy({ tree, screen: 'bar', root: c.root ?? null, members: c.hit ? [c.hit] : c.members, say: (s) => c.say?.(s), words: (n) => t('baro.say.narrowed', n) }); },
    Body: FpchartBody, // (step 4 — rc8's FP window, given its bar · options · the store's fields from outside)
    min: { w: 280, h: 220 }, // (rc8's floating window's smallest — ChartWindow)
  },
]);
