// 5단계 차례 8 걸음 5 (S5_차례8_걸음0 §3 — ARCH_05 6.2, the rules the five moved windows made): every 2판 window kind
// keeps them — R1 four scopes · R2 every option has a place beside the ribbon (S5-21a) · the tool row's buttons counted:
// the frame draws ten, the rest go to ⋯ — the kinds over ten are named here (a new one over ten is seen, not hidden) ·
// every option's and value's words are terms · R7 carry only on window options.
import { describe, expect, it } from 'vitest';
import { hasTerm } from '../core/terms';
import type { OptionDef, WindowKind } from '../core/windows/kind';
import { KINDS } from './kinds';
import './terms';

/** The buttons an option puts on the tool row (a pick: one per value — or one with its list, `toolsOne`). */
const buttons = (o: OptionDef) => (!o.place?.tools ? 0 : o.type === 'pick' && !o.toolsOne ? (o.values?.length ?? 1) : 1);
const toolRow = (k: WindowKind) => (k.options ?? []).reduce((n, o) => n + buttons(o), 0) + (k.commands ?? []).filter((c) => c.place?.tools != null).length;

describe('option rules (ARCH_05 6.2 — 차례 8 걸음 5)', () => {
  it('R1: four scopes', () => {
    const bad = KINDS.list.flatMap((k) => (k.options ?? []).filter((o) => !['window', 'kind', 'group', 'app'].includes(o.scope)).map((o) => `${k.id}.${o.key}`));
    expect(bad).toEqual([]);
  });
  it('R2: no option on the ribbon only — a tool row · menu · detail place too', () => {
    const bad = KINDS.list.flatMap((k) => (k.options ?? []).filter((o) => !(o.place?.tools || o.place?.menu || o.place?.detail)).map((o) => `${k.id}.${o.key}`));
    // (7단계 차례 4 걸음 1b: not options one sets — the 원인 분석 view's own choices kept with the window; named here, not hidden)
    expect(bad).toEqual(['whatif.steps', 'whatif.assume', 'whatif.stepsOpen', 'similar.tab', 'similar.cams', 'similar.axes', 'similar.cross', 'similar.ref', 'modelfit.good', 'modelfit.low', 'modelfit.sel', 'modelfit.factor', 'rollmatrix.assume', 'rolldiag.d1roll', 'causean.fam', 'causean.cand', 'causean.rolls', 'causean.expandSmall']); // (만약 보기: the assumptions set in the window's body — kept with it) // (rc5 #3: the tab is on the tool row now · 차례 5 걸음 3: Sankey A's [그래도 펼쳐 보기] — pressed in the picture) // (rc9 비슷한 것 찾기: the tab · cameras · axes · scope · reference — on the window's own head row, kept with it)
  });
  it('R2: the tool row — the kinds over ten (the rest under ⋯) are these, by name', () => {
    const over = KINDS.list.filter((k) => toolRow(k) > 10).map((k) => `${k.id} ${toolRow(k)}`);
    expect(over).toEqual([]); // (S5-21a had FP 연속 차트 · FP 차트 at 11 — 검토 S7-57b §1-1: 홀짝 one button + its list, 전체 · 반복 · 흐름 on the row — both within ten)
  });
  it('words: every option · value has its term', () => {
    const missing = KINDS.list.flatMap((k) => (k.options ?? []).flatMap((o) => [o.term, ...(o.values ?? []).map((v) => v.term)]).filter((t) => !hasTerm(t)));
    expect(missing).toEqual([]);
  });
});
