// 6단계 걸음 7 — 층 상세's options (S6_걸음0 §2): rc8's LayerDetail kept the box / split view in the session (ld.split) and read
// the coordinates and a camera off from the app store. By whose: what it draws = the window (the picture: box · split · the
// coordinates · a camera off — estimated · 0,0 · measured).
import type { OptionDef } from '../core/windows/kind';

const T = (key: string) => `baro.opt.barlayer.${key}`;
const v = (key: string, ids: string[]) => ids.map((id) => ({ id, term: `baro.opt.barlayer.${key}.${id}` }));

export const BARLAYER_OPTIONS: OptionDef[] = [
  { key: 'view', term: T('view'), scope: 'window', type: 'pick', values: v('view', ['box', 'split']), initial: 'box', calc: false, onTarget: 'keep', place: { tools: 10, ribbon: true, menu: true } },
  { key: 'coord', term: T('coord'), scope: 'window', type: 'pick', toolsOne: true, values: v('coord', ['rel', 'abs', 'both']), initial: 'rel', calc: false, onTarget: 'keep', place: { tools: 20, ribbon: true, menu: true } },
  { key: 'offMode', term: T('offMode'), scope: 'window', type: 'pick', values: v('offMode', ['est', 'zero', 'raw']), initial: 'est', calc: false, onTarget: 'keep', place: { ribbon: true, detail: true, menu: true } },
];
