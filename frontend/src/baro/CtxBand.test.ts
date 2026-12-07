// 7-나 걸음 2 (R1): the context strip's chips — from the slots (missing says so · another model faint · later · none: no chip) · the
// window's units → the context target.
import { describe, expect, it } from 'vitest';
import './terms';
import { ctxChips, ctxTargetOf } from './CtxBand';

describe('the context strip', () => {
  it('the target from the units', () => {
    const u = [{ kind: 'roll', id: 'EQ017|CM31|R1@t', root: 'ds' }, { kind: 'roll', id: 'EQ017|CM31|R2@t', root: 'ds' }] as never;
    expect(ctxTargetOf(u, 'ds')).toMatchObject({ eq: 'EQ017', product: 'CM31', rolls: ['R1@t', 'R2@t'], bar: null });
    expect(ctxTargetOf([{ kind: 'bar', id: 'EQ1|M|t|Bar1|S1', root: 'ds' }] as never, 'ds')).toMatchObject({ eq: 'EQ1', bar: 'EQ1|M|t|Bar1|S1' });
    expect(ctxTargetOf([], 'ds')).toBeNull();
  });
  it('the chips: made · not made · another model · later gives none', () => {
    const c = ctxChips({ eq: { state: 'ready', data: { verdict: '사행 문제', at: 't' } }, roll: { state: 'ready', data: { marked: { 'R1@t': ['sway'], 'R2@t': [] } } },
      span: { state: 'ready', data: { n: 1, of: 2 } }, bar: { state: 'ready', data: { labels: [] } }, model: { state: 'later' } }, 'EQ017');
    expect(c.map((x) => x.text)).toEqual(['설비 EQ017 · 사행 문제', '롤 · 표지: 사행', '구간 1 / 2 롤', 'bar · 평소 범위']);
    const m = ctxChips({ eq: { state: 'missing', act: 'cause' }, roll: { state: 'missing', act: 'l1' } }, 'EQ1');
    expect(m.map((x) => [x.text, x.tone])).toEqual([['설비 EQ1 · 원인 분석 전', 'muted'], ['설비 분석 전', 'muted']]);
    const o = ctxChips({ eq: { state: 'ready', data: { verdict: '자리 잡기', other_model: 'CM17' } } }, 'EQ1');
    expect(o[0]).toMatchObject({ text: '설비 EQ1 · 자리 잡기 (다른 모델 CM17)', tone: 'faint' });
  });
});
