// rc9 모델 맞춤 보기 (시험) — the pure layout (baro/modelfit): ① the ranking's columns · scale · group boxes · the first groups by
// the options · the popover's rules (1 ~ 4 a group) · ③ the waterfall's steps end at the low mean (sum = the head's margin
// difference, the closure a step) · ② the shared axis and the histogram bars.
import { describe, expect, it } from 'vitest';
import { AFTER_MIN, enLines, hoverMarks, pinBoxes, LOUD, MAX_STEPS, MODELFIT, afterStep, afterTip, bandCol, bandLayout, bigShareLine, camIn, closureTip, headMiss, phNoneStrong, phStrong, pickState, spreadFracs, firstGroups, sortModels, groupsKey, groupsOf, headNums, histBars, impactMarks, moveEq, moveOff, repPair, sharedAxis, splitName, stepsSum,
  trendIn, waterfallSteps, sizeUnit, type Answer, type Factor, type Margins, type ModelRow, type Parts, type RankRow, type Ready } from './modelfit';
import { oneModelOf } from './eqrankBody';
import { t } from '../core/terms';
import { KINDS } from './kinds';
import { cellOf, kindRows, levelOf } from './levels';
import './terms';

const row = (eq: string, mid: number, level: RankRow['level'] = 'judge', cam = false, rolls: number[] = [mid]): RankRow => ({ eq, rank: 0, n_rolls: rolls.length, n_bars: 10 * rolls.length, mid,
  lo: mid - 1, hi: mid + 1, roll_mids: rolls.map((m, i) => ({ roll: `R${i}`, mid: m, n: 10 })), share: { A: 90, B: 10, C: 0 }, bad_b: 10, bad_c: 0, level, tag: null, cam });
const f = (key: string, d: number, name = `${key} (${key.toUpperCase()})`): Factor => ({ key, name, d, good: 1, low: 1 + d, lo: null, hi: null, index: null });
const ready = (top: Factor[], less: Factor[], others: number, total: number): Ready => {
  const sum = top.reduce((a, x) => a + x.d, 0) + less.reduce((a, x) => a + x.d, 0) + others;
  return { why: null, total, lo: null, hi: null, closure: Math.round((total - sum) * 1e4) / 1e4, loud: false, off_bars: 0, capped: 0, n_bars: 100, paired: false, top, less,
    factors: [...top, ...less], others: { n: others ? 2 : 0, d: others, keys: [] }, good: { n_bars: 50, n_rolls: 5 }, low: { n_bars: 50, n_rolls: 5 } };
};
/** One closure part (REVIEW S8-24b §1-1): its d (low − good) and its bars on each side. */
const P = (d: number, nGood: number, nLow: number) => ({ d, n: nGood + nLow, n_good: nGood, n_low: nLow });
/** The four parts adding up to `closure` — `after` given, the rest spread over capped · other · round. */
const parts4 = (closure: number, after: number): Parts => {
  const left = closure - after;
  return { capped: P(left * 0.25, 0, 1), after: P(after, 2, 20), other: P(left * 0.25, 0, 3), round: P(left * 0.5, 100, 100), rest: 0 };
};

describe('modelfit ① ranking layout', () => {
  const rows = [row('A', 95), row('B', 94), row('C', 93, 'trend'), row('D', 92), row('E', 91), row('X', 99, 'cannot')];
  it('columns in rank order · the ones that cannot be told apart folded · group boxes over neighbouring columns', () => {
    const L = bandLayout(rows, { good: ['A', 'B'], low: ['D', 'E'] }, { colW: 80, left: 40, modelMid: 93 });
    expect(L.cols.map((c) => c.row.eq)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(L.cannot.map((r) => r.eq)).toEqual(['X']);
    expect(L.cols.map((c) => c.side)).toEqual(['good', 'good', null, 'low', 'low']);
    expect(L.boxes).toEqual([{ side: 'good', x0: 40, x1: 200 }, { side: 'low', x0: 280, x1: 440 }]);
    expect(L.w).toBe(40 + 6 * 80);
    expect(L.y0).toBeLessThanOrEqual(90);
    expect(L.y1).toBeGreaterThanOrEqual(100); // (the folded one's middle is in the scale too)
    expect(bandLayout(rows, null, { colW: 80, left: 40, modelMid: null, open: true }).cols).toHaveLength(6);
  });
  it('a group split by another column → two boxes · scroll past 14', () => {
    const L = bandLayout(rows, { good: ['A', 'C'], low: ['E'] }, { colW: 80, left: 0, modelMid: null });
    expect(L.boxes.map((b) => b.side)).toEqual(['good', 'good', 'low']);
    const many = Array.from({ length: 15 }, (_, i) => row(`E${i}`, 90 + i * 0.1));
    expect(bandLayout(many, null, { colW: 80, left: 0, modelMid: null }).scroll).toBe(true);
  });
  it('the scale is at least 4 %p', () => {
    const L = bandLayout([row('A', 95), row('B', 95)], null, { colW: 80, left: 0, modelMid: 95 });
    expect(L.y1 - L.y0).toBeGreaterThanOrEqual(4);
  });
});

const WANT2 = { size: 2, trend: false, cam: false };
describe('modelfit groups', () => {
  const rows = [row('A', 95), row('B', 94, 'judge', true), row('C', 93, 'trend'), row('D', 92), row('E', 91), row('F', 90), row('G', 89, 'trend')];
  it('the first groups (REVIEW S8-24 사): comparable, no camera · ≥ 2 × size → size each · 2 ~ 3 → one each · under two → trend join', () => {
    expect(firstGroups(rows, { size: 2, trend: false, cam: false })).toEqual({ good: ['A', 'D'], low: ['E', 'F'], loose: false });
    expect(firstGroups(rows, { size: 2, trend: false, cam: true })).toEqual({ good: ['A', 'B'], low: ['E', 'F'], loose: false });
    expect(firstGroups(rows, { size: 1, trend: true, cam: false })).toEqual({ good: ['A'], low: ['G'], loose: true });
    expect(firstGroups(rows, { size: 3, trend: false, cam: false })).toEqual({ good: ['A', 'D'], low: ['E', 'F'], loose: false }); // (four comparable — two each, no trend)
    expect(firstGroups(rows, { size: 3, trend: true, cam: false })).toEqual({ good: ['A', 'C', 'D'], low: ['E', 'F', 'G'], loose: true }); // (trend asked)
    const three = [row('A', 95), row('B', 94), row('C', 93, 'trend'), row('D', 92)];
    expect(firstGroups(three, { size: 2, trend: false, cam: false })).toEqual({ good: ['A'], low: ['D'], loose: false }); // (three comparable — one each)
    const one = [row('A', 95), row('B', 94, 'trend'), row('C', 93, 'trend'), row('D', 92, 'cannot')];
    expect(firstGroups(one, { size: 2, trend: false, cam: false })).toEqual({ good: ['A'], low: ['C'], loose: true }); // (one comparable — the trend ones join)
    expect(firstGroups([row('A', 95), row('D', 92, 'cannot')], WANT2)).toBeNull();
    expect(trendIn(one, ['A'])).toBe(false);
    expect(trendIn(one, ['C'])).toBe(true);
  });
  it('[대표 bar 3D 나란히]: each group\'s first equipment with a representative', () => {
    const has = (e: string) => e !== 'A' && e !== 'E';
    expect(repPair({ good: ['A', 'B'], low: ['E', 'F'] }, has)).toEqual(['B', 'F']);
    expect(repPair({ good: ['A'], low: ['F'] }, has)).toEqual([null, 'F']);
  });
  it('the popover: 1 ~ 4 a group, never emptied', () => {
    const g = { good: ['A', 'B'], low: ['E'] };
    expect(moveOff(g, 'A', 'good')).toBe('baro.mf.move.already');
    expect(moveOff(g, 'E', 'good')).toBe('baro.mf.move.empty'); // (the low group would be empty)
    expect(moveOff(g, 'E', 'none')).toBe('baro.mf.move.empty');
    expect(moveOff(g, 'A', 'none')).toBeNull();
    expect(moveOff(g, 'C', 'none')).toBe('baro.mf.move.out');
    expect(moveOff({ good: ['A', 'B', 'C', 'D'], low: ['E'] }, 'F', 'good')).toBe('baro.mf.move.full');
    expect(moveEq(g, 'C', 'low')).toEqual({ good: ['A', 'B'], low: ['E', 'C'] });
    expect(moveEq(g, 'B', 'low')).toEqual({ good: ['A'], low: ['E', 'B'] });
    expect(moveEq(g, 'A', 'none')).toEqual({ good: ['B'], low: ['E'] });
    expect(moveEq(g, 'E', 'good')).toBe(g); // (off — unchanged)
    expect(moveEq({ good: [], low: [] }, 'A', 'good')).toEqual({ good: ['A'], low: [] }); // (too few for the first groups — a press starts them)
  });
  it('kept with the window per model', () => {
    expect(groupsOf(groupsKey('CM09', ['A', 'B']), 'CM09')).toEqual(['A', 'B']);
    expect(groupsOf(groupsKey('CM09', ['A']), 'CM10')).toEqual([]);
    expect(groupsKey('CM09', [])).toBe('');
    expect(groupsOf(undefined, 'CM09')).toEqual([]);
  });
});

describe('modelfit ③ waterfall · ② shared axis', () => {
  it('the steps go from the good mean down to the low mean — their sum is the margin difference (closure a step)', () => {
    const w = ready([f('f_tilt', 1.2), f('f_envelope', 0.6)], [f('f_twist', -0.4)], 0.2, 2.0);
    const s = waterfallSteps(w, 94);
    expect(s.map((x) => x.kind)).toEqual(['factor', 'factor', 'others', 'less', 'closure']);
    expect(stepsSum(s)).toBeCloseTo(2.0, 9);
    expect(s[0].from).toBe(94);
    expect(s[s.length - 1].to).toBeCloseTo(92, 9);
    for (let i = 1; i < s.length; i++) expect(s[i].from).toBeCloseTo(s[i - 1].to, 9);
    expect(s[3].to).toBeGreaterThan(s[3].from); // (used less — the margin goes up)
    expect([s[0].name, s[0].en]).toEqual(['f_tilt', 'F_TILT']);
  });
  it('closure 0 → no closure step · the server\'s real numbers (CM09 big copy) add up', () => {
    const w = ready([f('a', 1)], [], 0, 1);
    expect(waterfallSteps(w, 90).map((x) => x.kind)).toEqual(['factor']);
    const cm = ready([f('f_residual', 1.1599), f('f_scale_jitter', 0.9274), f('f_tilt', 0.7427), f('f_envelope', 0.6147), f('f_rotation_jitter', 0.2705)],
      [f('f_twist', -0.6794), f('f_scale_drift', -0.4151), f('f_scale_profile', -0.0778), f('f_zigzag', -0.0282), f('f_bow', -0.0208)], 0.2129, 3.1918);
    expect(cm.closure).toBeCloseTo(0.4848, 3);
    const s = waterfallSteps(cm, 94.3869);
    expect(stepsSum(s)).toBeCloseTo(3.1918, 9);
    // (REVIEW S8-24 나: ≤ 9 steps — the fifth 'more' factor joins '그 밖' · two 'less' + '그 밖 덜 씀' · the closure)
    expect(s.length).toBeLessThanOrEqual(MAX_STEPS);
    expect(s.map((x) => x.kind)).toEqual(['factor', 'factor', 'factor', 'factor', 'others', 'less', 'less', 'lessOthers', 'closure']);
    expect(s.map((x) => x.key).slice(5, 7)).toEqual(['f_twist', 'f_scale_drift']);
    expect(s[4].n).toBe(3);
    expect(s[7].n).toBe(3);
    expect(s[s.length - 1].to).toBeCloseTo(91.1951, 9);
  });
  it('names: "경사 (Tilt)" → name · English', () => {
    expect(splitName('경사 (Tilt)')).toEqual(['경사', 'Tilt']);
    expect(splitName('국부 변형·측정 (Residual)')).toEqual(['국부 변형·측정', 'Residual']);
    expect(splitName('그 밖')).toEqual(['그 밖', null]);
  });
  const m: Margins = { step: 0.5, lo: 80, good: { n: 100, mean: 94, counts: [1, ...Array(20).fill(0), 10, 20, 30, 20, 10, 9], share: { A: 99, B: 1, C: 0 }, bad_b: 1 },
    low: { n: 50, mean: 91, counts: [0, ...Array(18).fill(0), 5, 10, 20, 10, 5, 0, 0, 0], share: { A: 80, B: 20, C: 0 }, bad_b: 20 } };
  it('the shared axis holds both means and every step, not the far tail', () => {
    const w = ready([f('a', 3)], [], 0, 3);
    const ax = sharedAxis(m, waterfallSteps(w, 94));
    expect(ax.y0).toBeLessThanOrEqual(91);
    expect(ax.y1).toBeGreaterThanOrEqual(94);
    expect(ax.y0).toBeGreaterThan(80); // (the one bar at 80 % is a tail — counted apart)
    expect(ax.y1 - ax.y0).toBeGreaterThanOrEqual(4);
  });
  it('the histogram bars: widths by the side\'s largest bin · outside the axis counted apart', () => {
    const h = histBars(m.good, m.lo, m.step, 89, 93);
    expect(h.below).toBe(1);
    expect(h.above).toBe(9);
    expect(h.bars.reduce((a, b) => (b.w > a ? b.w : a), 0)).toBe(1);
    expect(h.bars.every((b) => b.a >= 89 && b.b <= 93)).toBe(true);
    expect(h.bars.reduce((a, b) => a + b.n, 0) + h.below + h.above).toBe(100);
    expect(histBars(null, 80, 0.5, 0, 1)).toEqual({ bars: [], below: 0, above: 0 });
  });
  it('the head: margin difference = the waterfall total · B or worse · two largest factors', () => {
    const a = { margins: m, waterfall: ready([f('f_tilt', 2, '경사 (Tilt)'), f('f_bow', 1, '휨 (Bow)')], [], 0, 3) } as unknown as Answer;
    expect(headNums(a)).toEqual({ diff: 3, badGood: 1, badLow: 20, top2: ['경사', '휨'] });
    const b = { margins: m, waterfall: { why: 'no_factors' } } as unknown as Answer;
    expect(headNums(b).diff).toBe(3);
  });
});

describe('modelfit level row (§1)', () => {
  const r = kindRows(KINDS.list).find((x) => x.id === 'modelfit')!;
  const ep = (eq: string, m: string) => ({ root: 'd', kind: 'product', id: `${eq}|${m}` });
  it('one model opens · two ~ four paged (open) · five off · nothing off', () => {
    expect(r).toBeTruthy();
    expect(cellOf(r, levelOf([ep('E1', 'M1')])).cell).toBe('open');
    expect(cellOf(r, levelOf([ep('E1', 'M1'), ep('E2', 'M1')])).cell).toBe('open');
    expect(cellOf(r, levelOf(['M1', 'M2', 'M3', 'M4'].map((m) => ep('E1', m)))).cell).toBe('open');
    const five = cellOf(r, levelOf(['M1', 'M2', 'M3', 'M4', 'M5'].map((m) => ep('E1', m))));
    expect(five.cell).toBe('none');
    expect(five.why).toMatchObject({ term: 'baro.level.why.models4' });
    expect(cellOf(r, levelOf([{ root: 'd', kind: 'eq', id: 'E1' }, { root: 'd', kind: 'eq', id: 'E2' }])).cell).toBe('none'); // (equipments, their models not read: '제품 모델을 하나 고르세요')
  });
  it('the switch: on → no off · off → \'시험 — 꺼짐\'', () => {
    expect(KINDS.get('modelfit')?.off).toBe(MODELFIT.on ? undefined : 'baro.off.modelfit');
  });
});

describe('modelfit ③ step cap · ① column · ④ impact marks', () => {
  it('fewer kinds → the five largest kept; a rest of one known factor by its name', () => {
    const w = ready([f('a', 1), f('b', 0.9), f('c', 0.8), f('d', 0.7), f('e', 0.6)], [f('x', -0.5), f('y', -0.3), f('z', -0.1)], 0, 3);
    const s = waterfallSteps(w, 90);
    expect(s.map((x) => x.kind)).toEqual(['factor', 'factor', 'factor', 'factor', 'factor', 'less', 'less', 'less', 'closure']); // (z alone — named)
    expect(s[7].key).toBe('z');
    expect(stepsSum(s)).toBeCloseTo(3, 9);
  });
  it('the column spreads to the width, 84 ~ 150 px', () => {
    expect(bandCol(10, 1900, 40)).toBe(150);
    expect(bandCol(10, 1300, 40)).toBe(125);
    expect(bandCol(30, 1300, 40)).toBe(84);
    const L = bandLayout([row('A', 95), row('X', 90, 'cannot')], null, { colW: 150, left: 40, modelMid: null, width: 1800 });
    expect(L.w).toBe(1800);
    expect(L.cannotX).toBe(1800 - 75);
  });
  it('impact marks: one when the low group agrees, else each named', () => {
    expect(impactMarks({ E1: 'none', E2: 'none' })).toEqual([{ eq: null, s: 'none' }]);
    expect(impactMarks({ E1: null, E2: null })).toEqual([{ eq: null, s: null }]);
    expect(impactMarks({ E1: 'big', E2: null })).toEqual([{ eq: 'E1', s: 'big' }, { eq: 'E2', s: null }]);
    expect(impactMarks(null)).toBeNull();
  });
});

describe('modelfit ④ size unit', () => {
  it('µm for the three sizes · × for the camera ratio · none for the rest', () => {
    expect(['settle', 'radius', 'sway', 'cam_noise', 'jig', 'cam_flip'].map(sizeUnit)).toEqual([' µm', ' µm', ' µm', ' ×', '', '']);
  });
});

describe('modelfit REVIEW S8-24 §3 아 · 자 · §4', () => {
  it('아: the closure tooltip names the parts and they add up to the closure', () => {
    // (signed as the step's label — the margin's change, − closure)
    const w = { closure: -0.48, parts: { capped: P(-0.38, 1, 7), after: P(0, 0, 0), other: P(-0.09, 4, 12), round: P(-0.01, 450, 450), rest: 0 } };
    expect(closureTip(w, t)).toBe('어긋남 +0.48 %p = 100 을 넘게 쓴 bar 8 개 +0.38 · 그 밖(우리 셈이 표보다 1 %p 넘게 낮음) bar 16 개 +0.09 · 반올림 +0.01');
    // (a part with no bar left out · a rest past 0.005 said · no parts: the closure alone)
    expect(closureTip({ closure: 0.1, parts: { capped: P(0, 0, 0), after: P(0.09, 4, 12), other: P(0, 0, 0), round: P(-0.01, 450, 450), rest: 0.02 } }, t))
      .toBe('어긋남 -0.10 %p = 등급이 정해진 뒤 더 잃은 bar 16 개 -0.09 · 반올림 +0.01 · 요인 합 ≠ 묶음 합 -0.02');
    expect(closureTip({ closure: 0.2, parts: null }, t)).toBe('어긋남 -0.20 %p');
    expect(closureTip({ closure: null }, t)).toBe('');
  });
  it('자: the picker sorts comparable most first (then trend only · equipments · name)', () => {
    const m = (model: string, judge: number, trend = 0, n_eq = judge + trend): ModelRow => ({ model, n_eq, judge, trend, cannot: 0, n_bars: 100, spread: null, eqs: [] });
    const rows = [m('CM01', 1, 3), m('CM02', 4), m('CM03', 4, 1), m('CM00', 1, 3), m('CM05', 0, 0, 2)];
    expect(sortModels(rows).map((r) => r.model)).toEqual(['CM03', 'CM02', 'CM00', 'CM01', 'CM05']);
    expect(rows[0].model).toBe('CM01'); // (a copy — the answer is not reordered in place)
  });
  it('자 · S8-24b §2 ①: nothing picked — the kind says bodyWhenEmpty (the body draws the picker with no unit) · no data set stand-in', () => {
    const k = KINDS.get('modelfit')!;
    expect(MODELFIT.on).toBe(true);
    expect(k.bodyWhenEmpty).toBe(true);
    expect((k.takes as { empty?: string }).empty).toBeUndefined(); // (the old hook: the data set filled to a product '' — gone)
    expect(KINDS.list.filter((x) => x.bodyWhenEmpty).map((x) => x.id)).toEqual(['modelfit']);
  });
  it('S8-24b §2 ③: the picker\'s \'견줄 수 있음\' says the camera-marked ones it includes', () => {
    const m = (model: string, judge: number, cam?: number): ModelRow => ({ model, n_eq: judge, judge, judge_cam: cam, trend: 0, cannot: 0, n_bars: 100, spread: null, eqs: [] });
    expect(camIn([m('A', 4, 1), m('B', 3, 2), m('C', 1, 0)])).toBe(3);
    expect(camIn([m('A', 4, 1), m('B', 3)])).toBeNull(); // (an older answer — not said)
    expect(camIn([])).toBeNull();
    expect(t('baro.mf.pk.judgeCam', { n: 2 })).toBe('(카메라 의심 2 포함)');
    expect(t('baro.mf.pk.judgeTip', { n: 3 })).toContain('(카메라 의심 3 포함)');
  });
  it('S8-24a §1: the head\'s grey mismatch mark only past 0.5 %p (|closure|) · none without factors', () => {
    expect(LOUD).toBe(0.5);
    expect(headMiss({ waterfall: ready([f('a', 1)], [], 0, 1.6) }, t)).toBe('어긋남 0.60 %p');
    expect(headMiss({ waterfall: ready([f('a', 3)], [], 0, 0.13) }, t)).toBe('어긋남 2.87 %p'); // (negative closure — its size)
    expect(headMiss({ waterfall: ready([f('a', 1)], [], 0, 1.5) }, t)).toBe(''); // (exactly 0.5 — quiet, as the server's LOUD)
    expect(headMiss({ waterfall: { why: 'no_factors' } }, t)).toBe('');
    expect(headMiss({ waterfall: null }, t)).toBe('');
  });
  it('S8-24b §1-3: the head names the \'after\' part past 0.5 · what is left of the closure past 0.5 as \'어긋남\'', () => {
    const w = (closure: number, after: number) => ({ ...ready([f('a', 3)], [], 0, 3 + closure), parts: parts4(closure, after) });
    expect(headMiss({ waterfall: w(2.87, 2.8) }, t)).toBe('등급 뒤 더 잃음 2.80 %p'); // (the field's: all of it lost after the grade)
    expect(headMiss({ waterfall: w(2.0, 1.0) }, t)).toBe('등급 뒤 더 잃음 1.00 %p · 어긋남 1.00 %p');
    expect(headMiss({ waterfall: w(0.6, 0.4) }, t)).toBe('어긋남 0.60 %p'); // (the 'after' part quiet — the whole closure, as before)
    expect(headMiss({ waterfall: w(1.2, 0.5) }, t)).toBe('어긋남 1.20 %p'); // (exactly 0.5 — quiet)
    expect(headMiss({ waterfall: w(-0.6, -0.6) }, t)).toBe('등급 뒤 더 잃음 -0.60 %p'); // (the good group lost more after its grade)
    expect(headMiss({ waterfall: w(0.4, 0.4) }, t)).toBe('');
  });
  it('S8-24a §1: the mismatch tooltip says each side\'s share of bars off by more than 1 %p', () => {
    const sides = { good: { off_big_pct: 22 }, low: { off_big_pct: 72.4 } };
    expect(bigShareLine(sides, t)).toBe('요인의 합이 마진과 1 %p 넘게 다른 bar — 좋은 22 % · 낮은 72.4 %');
    expect(closureTip({ closure: 0.2, parts: null, ...sides }, t)).toBe('어긋남 -0.20 %p\n요인의 합이 마진과 1 %p 넘게 다른 bar — 좋은 22 % · 낮은 72.4 %');
    // (an older answer · a side with no bar: the line left out)
    expect(bigShareLine({ good: { off_big_pct: 22 }, low: { off_big_pct: null } }, t)).toBe('');
    expect(bigShareLine({}, t)).toBe('');
    expect(closureTip({ closure: 0.2, parts: null, good: { off_big_pct: 22 } }, t)).toBe('어긋남 -0.20 %p');
  });
  it('S8-24a §2: a ④ row is strong only when the low group shows it on more of its rolls', () => {
    const r = (g: number | null, l: number | null) => ({ good: { pct: g }, low: { pct: l } });
    expect(phStrong(r(58.3, 100))).toBe(true);
    expect(phStrong(r(100, 58.3))).toBe(false); // (more in the good group — the field's 12 / 12 vs 7 / 12)
    expect(phStrong(r(40, 40))).toBe(false);
    expect(phStrong(r(null, null))).toBe(false);
    expect(phStrong(r(0, 0))).toBe(false);
    expect(phStrong(r(null, 30))).toBe(true); // (a side not seen counts as 0)
    expect(phStrong(r(10, null))).toBe(false);
  });
  it('§4: 설비 순위 reads one model from its units\' model marks', () => {
    const u = (eq: string, from: { kind: string; id: string }[]) => ({ ref: { root: 'r', kind: 'eq', id: eq }, marks: [], from: from.map((x) => ({ root: 'r', ...x })) });
    expect(oneModelOf([u('EQ1', [{ kind: 'product', id: 'EQ1|CM09' }]), u('EQ2', [{ kind: 'roll', id: 'EQ2|CM09|R1' }])])).toBe('CM09');
    expect(oneModelOf([u('EQ1', [{ kind: 'product', id: 'EQ1|CM09' }]), u('EQ2', [{ kind: 'product', id: 'EQ2|CM01' }])])).toBeNull();
    expect(oneModelOf([u('EQ1', [{ kind: 'product', id: 'EQ1|CM09' }]), u('EQ2', [{ kind: 'eq', id: 'EQ2' }])])).toBeNull();
    expect(oneModelOf([u('EQ1', [{ kind: 'dataset', id: 'r' }])])).toBeNull();
  });
});

describe('modelfit REVIEW S8-24b §1 — the closure in four · the waterfall\'s end in two', () => {
  const four: Parts = { capped: P(0.2, 0, 1), after: P(1.5, 2, 20), other: P(-0.1, 0, 3), round: P(0.4, 100, 100), rest: 0 };
  it('the four parts in the tooltip · the grey step\'s (split) leaves the \'after\' part out and says closure − after', () => {
    const w = { ...ready([f('a', 3)], [], 0, 5), parts: four };
    expect(w.closure).toBe(2);
    expect(closureTip(w, t)).toBe('어긋남 -2.00 %p = 100 을 넘게 쓴 bar 1 개 -0.20 · 등급이 정해진 뒤 더 잃은 bar 22 개 -1.50 · 그 밖(우리 셈이 표보다 1 %p 넘게 낮음) bar 3 개 +0.10 · 반올림 -0.40');
    expect(closureTip(w, t, true)).toBe('어긋남 -0.50 %p = 100 을 넘게 쓴 bar 1 개 -0.20 · 그 밖(우리 셈이 표보다 1 %p 넘게 낮음) bar 3 개 +0.10 · 반올림 -0.40');
    expect(afterTip(w, t)).toBe('등급이 정해진 뒤 더 잃음 -1.50 %p — 요인은 등급이 마지막으로 떨어진 층에서 가르고, 표의 마진은 끝 층까지 더 내려간 값 · 그 차가 1 %p 넘는 bar 22 개(좋은 2 · 낮은 20)');
  });
  it('the factors end at the grade layer → the named step \'등급이 정해진 뒤 더 잃음\' → the grey rest; the sum stays the difference', () => {
    const w = { ...ready([f('a', 3)], [], 0, 5), parts: four };
    const s = waterfallSteps(w, 90);
    expect(s.map((x) => x.kind)).toEqual(['factor', 'after', 'closure']);
    expect(s[1].from).toBeCloseTo(87, 9); // (where the factor steps end — the two groups' difference at the grade layer closed)
    expect(s[1].d).toBe(1.5);
    expect(s[2].d).toBeCloseTo(0.5, 9);
    expect(stepsSum(s)).toBeCloseTo(5, 9);
    expect(s[s.length - 1].to).toBeCloseTo(85, 9);
    expect(afterStep(w)).toBe(1.5);
  });
  it('the named step only from AFTER_MIN (0.3 %p, its size) — under it one grey step as before', () => {
    expect(AFTER_MIN).toBe(0.3);
    const at = (closure: number, after: number) => ({ ...ready([f('a', 3)], [], 0, 3 + closure), parts: parts4(closure, after) });
    const under = at(2, 0.29), s0 = waterfallSteps(under, 90);
    expect(s0.map((x) => x.kind)).toEqual(['factor', 'closure']);
    expect(s0[1].d).toBe(2);
    expect(afterStep(under)).toBeNull();
    expect(afterTip(under, t)).toBe('');
    expect(closureTip(under, t, true)).toContain('등급이 정해진 뒤 더 잃은 bar 22 개 -0.29'); // (the grey step keeps the part)
    expect(waterfallSteps(at(2, 0.3), 90).map((x) => x.kind)).toEqual(['factor', 'after', 'closure']); // (exactly 0.3 — drawn)
    const all = waterfallSteps(at(2, 2), 90); // (all of the closure lost after the grade — no grey step left)
    expect(all.map((x) => x.kind)).toEqual(['factor', 'after']);
    expect(stepsSum(all)).toBeCloseTo(5, 9);
    const neg = waterfallSteps(at(-0.5, -0.4), 90); // (the good group lost more after its grade — the margin goes up)
    expect(neg.map((x) => x.kind)).toEqual(['factor', 'after', 'closure']);
    expect(neg[1].to).toBeGreaterThan(neg[1].from);
    expect(stepsSum(neg)).toBeCloseTo(2.5, 9);
    // (no parts · an older answer's parts without 'after': as before)
    expect(waterfallSteps(ready([f('a', 3)], [], 0, 5), 90).map((x) => x.kind)).toEqual(['factor', 'closure']);
    const old = { ...ready([f('a', 3)], [], 0, 5), parts: { capped: P(1, 0, 1), big: P(0.9, 0, 9), round: P(0.1, 9, 9), rest: 0 } as unknown as Parts };
    expect(waterfallSteps(old, 90).map((x) => x.kind)).toEqual(['factor', 'closure']);
    expect(closureTip(old, t, true)).toBe('어긋남 -2.00 %p = 100 을 넘게 쓴 bar 1 개 -1.00 · 반올림 -0.10');
  });
  it('the named step counts toward the nine — one more factor joins \'그 밖\'', () => {
    const cm = ready([f('f_residual', 1.1599), f('f_scale_jitter', 0.9274), f('f_tilt', 0.7427), f('f_envelope', 0.6147), f('f_rotation_jitter', 0.2705)],
      [f('f_twist', -0.6794), f('f_scale_drift', -0.4151), f('f_scale_profile', -0.0778), f('f_zigzag', -0.0282), f('f_bow', -0.0208)], 0.2129, 3.1918);
    const s = waterfallSteps({ ...cm, parts: parts4(cm.closure!, 0.4) }, 94.3869);
    expect(s.length).toBe(MAX_STEPS);
    expect(s.map((x) => x.kind)).toEqual(['factor', 'factor', 'factor', 'others', 'less', 'less', 'lessOthers', 'after', 'closure']);
    expect(s[3].n).toBe(4);
    expect(stepsSum(s)).toBeCloseTo(3.1918, 6);
  });
});

describe('modelfit REVIEW S8-25 §3 나 · §2 ⑤ — the picker\'s bar · no data set · ④ none more', () => {
  const m = (model: string, spread: number | null, bad_b?: number | null): ModelRow => ({ model, n_eq: 3, judge: 3, trend: 0, cannot: 0, n_bars: 100, spread, bad_b, eqs: [] });
  it('the spread bar is each row\'s share of the largest spread shown — none for a row without one', () => {
    expect(spreadFracs([m('A', 4), m('B', 1), m('C', null), m('D', 0)])).toEqual([1, 0.25, null, 0]);
    expect(spreadFracs([m('A', 0), m('B', 0)])).toEqual([0, 0]);
    expect(spreadFracs([m('A', null)])).toEqual([null]);
    expect(spreadFracs([])).toEqual([]);
  });
  it('the picker\'s state: no root → one line \'데이터 세트를 먼저 여세요\' (never waiting) · the answer not here → wait · no row → none', () => {
    expect(pickState('', null)).toBe('noset');
    expect(pickState('', { rows: [m('A', 1)] })).toBe('noset');
    expect(pickState('ds', null)).toBe('wait');
    expect(pickState('ds', { rows: [] })).toBe('none');
    expect(pickState('ds', { rows: [m('A', 1, 12.5)] })).toBe('rows');
    expect(t('baro.mf.pk.noSet')).toBe('데이터 세트를 먼저 여세요');
    expect(t('baro.mf.pk.bad')).toBe('B 이하 %');
  });
  it('④ no row strong → said once at the top; one strong row → the rows say it each', () => {
    const r = (g: number | null, l: number | null) => ({ good: { pct: g }, low: { pct: l } });
    expect(phNoneStrong([r(100, 58.3), r(40, 40), r(null, null), r(10, null)])).toBe(true);
    expect(phNoneStrong([r(100, 58.3), r(null, 30)])).toBe(false);
    expect(phNoneStrong([])).toBe(false);
    expect(t('baro.mf.ph.noneMore')).toBe('이 두 무리 사이에 더 많이 나온 현상 없음');
  });
});

describe('modelfit ③ step English names (검토 S8-27c ③)', () => {
  it('one line when it fits · else two at the space or hyphen nearest the middle', () => {
    expect(enLines('Twist', 80, 12)).toEqual(['(Twist)']);
    expect(enLines('Rotation jitter', 60, 12)).toEqual(['(Rotation', 'jitter)']);
    expect(enLines('Scale-profile', 60, 12)).toEqual(['(Scale-', 'profile)']);
    expect(enLines('Residual', 40, 12)).toEqual(['(Residual)']); // (no place to break — kept)
  });
});

describe('modelfit ① hover in ② ③ (검토 S8-27c ④ · M4)', () => {
  it('the band lo ~ hi and the rolls\' middles — the answer\'s numbers', () => {
    expect(hoverMarks({ mid: 92, lo: 90.5, hi: 93, roll_mids: [{ roll: 'R1', mid: 91, n: 3 }, { roll: 'R2', mid: 93.5, n: 2 }] })).toEqual({ mid: 92, band: [90.5, 93], rolls: [91, 93.5] });
    expect(hoverMarks({ mid: 92, lo: null, hi: 93, roll_mids: [] })).toEqual({ mid: 92, band: null, rolls: [] });
  });
});

describe('modelfit ① group boxes pinned while scrolled (검토 S8-27c ④ · M4)', () => {
  it('a box wholly out of the shown part → that end; partly shown → not pinned', () => {
    const boxes = [{ side: 'good' as const, x0: 40, x1: 200 }, { side: 'low' as const, x0: 1500, x1: 1650 }];
    expect(pinBoxes(boxes, 0, 1000)).toEqual([{ i: 1, side: 'low', at: 'right' }]);
    expect(pinBoxes(boxes, 600, 1000)).toEqual([{ i: 0, side: 'good', at: 'left' }]);
    expect(pinBoxes(boxes, 150, 1400)).toEqual([]);
  });
});
