// 상자 · 능선 · 밀도 걸음 4 · 자리 6 (S7_rc6_걸음0_상자_능선_밀도 §2 '단추'): the three windows' one button [겹친 선 | 능선] — first
// 겹친 선; past six curves a faint chip beside it says the ridge shows the order (never switched by itself · kept per window).
import type { OptionDef } from '../core/windows/kind';

export const STACK_OPTION: OptionDef = { key: 'stack', term: 'baro.opt.stack', scope: 'window', type: 'pick', toolsOne: true, initial: 'overlaid', calc: false, onTarget: 'keep', place: { tools: 35, menu: true },
  values: [{ id: 'overlaid', term: 'baro.opt.stack.overlaid' }, { id: 'ridge', term: 'baro.opt.stack.ridge' }] }; // (ids not 'lines' · 'plain' · 'overlay' — words of core / a kind: L-2)
export const MANY_CURVES = 6;
