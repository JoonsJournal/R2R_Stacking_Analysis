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
];
