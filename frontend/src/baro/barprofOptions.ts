// 6단계 걸음 7 — 층 성분's options (S6_걸음0 §2): rc8's LayerProfiles read the coordinates and the moving average from the
// app store (BarView's CoordToggle · MaInput set them). By whose: what it draws = the window (the coordinates: Datum 상대값 ·
// 보정값 · 둘 다) · how it draws = the kind (the moving average's layers — odd, 5 ~ 201). The section · the range are the
// group's zoom (later — 걸음 7 의 3D 와 함께).
import type { OptionDef } from '../core/windows/kind';

const T = (key: string) => `baro.opt.barprof.${key}`;
const v = (key: string, ids: string[]) => ids.map((id) => ({ id, term: `baro.opt.barprof.${key}.${id}` }));

export const BARPROF_OPTIONS: OptionDef[] = [
  { key: 'coord', term: T('coord'), scope: 'window', type: 'pick', toolsOne: true, values: v('coord', ['rel', 'abs', 'both']), initial: 'rel', calc: false, onTarget: 'keep', place: { tools: 10, ribbon: true, menu: true } },
  { key: 'ma', term: T('ma'), scope: 'kind', type: 'number', min: 5, max: 201, step: 2, initial: 31, calc: false, onTarget: 'keep', place: { ribbon: true, detail: true } },
  // 검토 S7-56b §1-2 (FEEDBACK_1201 B9 · B14 — rc8 에 있던 것): rc8's 추세 띠 (EventRail — the six lanes' trend segments · events ·
  // the decisive layers · the grade band) beside the profiles — rc8's [분석 표시] (on: the segments · events and the profiles'
  // fit lines) · rc8's 추세(Trend) 표 is the detail pane's 결과 tab (NOTE_1201b — barProfBody BarProfResult).
  // (S7-58 · NOTE_1201b §1: rc8's row inside the body → the tool row — the tool (선택 · 이동 · 확대·축소) · 이동평균 · 보정값 겹치기)
  { key: 'tool', term: T('tool'), scope: 'window', type: 'pick', values: ['select', 'pan', 'zoom'].map((id, i) => ({ id, term: `baro.opt.barprof.tool.${id}`, icon: ['span', 'pan', 'zin'][i] })), initial: 'select', calc: false, onTarget: 'keep', place: { tools: 5, menu: true, detail: true } },
  { key: 'maOn', term: T('maOn'), scope: 'window', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { tools: 22, detail: true, menu: true } },
  { key: 'absTrace', term: T('absTrace'), scope: 'window', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  { key: 'rail', term: T('rail'), scope: 'window', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { tools: 20, detail: true, menu: true } },
];
