// 7단계 차례 0 걸음 1: the level table (baro/levels) — what is picked → its level (nine) · a mixed pick read as its highest
// kind (only when mixed · said in one line · once) · the tables as PRECHECK_7 §5a and NOTE_1128 §2 write them · why a line is
// off in one frame.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TargetRef } from '../core/targets/types';
import { t } from '../core/terms';
import { KINDS } from './kinds';
import { ANALYSIS, LEVELS, STAGE7, analysisCell, barRow, cellOf, kindRows, levelOf, raisedLine, rowOf, whyOff, type Analysis, type Cell, type Level, type LevelRow, type Picked } from './levels';
import { R1, R2, R3, R4, ROOT, bar, eq, model, ref, say, tree } from './levelsFixture';
import './terms';
import { REP } from './rep';

describe('levelOf — what is picked → its level (nine)', () => {
  it.each<[string, TargetRef[], Level, object?]>([
    ['the data set', [ref('dataset', ROOT)], 'D'],
    ['the filtered ones', [ref('dataset', ROOT)], 'F', { filtered: true }],
    ['equipments', [eq('EQ1'), eq('EQ2')], 'E+'],
    ['one equipment', [eq('EQ1')], 'E1'],
    ['models', [model('EQ1|CM01'), model('EQ2|CM01')], 'P'],
    ['one equipment × model', [model('EQ1|CM01')], 'EP'],
    ['rolls', [R1, R2], 'R+'],
    ['one roll', [R1], 'R1'],
    ['bars', [bar('b1'), bar('b2')], 'B'],
  ])('%s', (_n, hits, level, o) => {
    const p = levelOf(hits, tree, o);
    expect([p.level, p.raised, p.empty]).toEqual([level, false, false]);
  });
  it('nine levels, each reached', () => { expect(LEVELS).toEqual(['D', 'F', 'E+', 'E1', 'P', 'EP', 'R+', 'R1', 'B']); });
  it('nothing picked: the data set in use (D · F while filtering), marked empty', () => {
    expect([levelOf([], tree).level, levelOf([], tree).empty, levelOf([], tree, { filtered: true }).level]).toEqual(['D', true, 'F']);
  });
  it('the counts: equipment · model (by its name) · equipment × model', () => {
    expect(levelOf([eq('EQ1')], tree).n).toMatchObject({ eq: 1, ep: 2, model: 2 });
    expect(levelOf([eq('EQ1'), eq('EQ2')], tree).n).toMatchObject({ eq: 2, ep: 3, model: 2 });
    expect(levelOf([model('EQ1|CM01'), model('EQ2|CM01')], tree).n).toMatchObject({ eq: 2, ep: 2, model: 1 });
    expect(levelOf([bar('b1'), bar('b3')], tree).n).toMatchObject({ bar: 2, roll: 2, ep: 2, eq: 2, model: 1 });
  });
  it('rolls of one equipment × model are not mixed; of two, mixed', () => {
    expect([levelOf([R1, R2], tree).mixed, rowOf(levelOf([R1, R2], tree))]).toEqual([false, 'R+']);
    expect([levelOf([R1, R3], tree).mixed, rowOf(levelOf([R1, R3], tree))]).toEqual([true, 'R+x']);
  });
  it('a bar whose roll is not read yet is not counted — said as unknown', () => {
    const p = levelOf([R1, R2, bar('nowhere')], tree);
    expect([p.level, p.raised, p.unknown, p.n.roll]).toEqual(['R+', true, 1, 2]);
  });
});

describe('a mixed pick — read as its highest kind (REVIEW_S6_27 §1 ②: the three)', () => {
  const mixed: [string, TargetRef[], Level, string][] = [
    ['an equipment + a bar', [eq('EQ1'), bar('b1')], 'E1', '섞여 설비로 봄'],
    ['two rolls + a bar', [R1, R2, bar('b3')], 'R+', '섞여 롤로 봄'],
    ['a model + a roll', [model('EQ1|CM01'), R1], 'EP', '섞여 제품 모델로 봄'],
  ];
  it.each(mixed)('%s → the highest kind picked, raised, its one line', (_n, hits, level, line) => {
    const p = levelOf(hits, tree);
    expect([p.level, p.raised, raisedLine(p)]).toEqual([level, true, line]);
  });
  it('① only when the pick is mixed: one kind is never raised — no line', () => {
    for (const hits of [[R1], [R1, R2], [R1, R3], [bar('b1'), bar('b3')], [eq('EQ1'), eq('EQ2')], [model('EQ1|CM01')], []]) {
      const p = levelOf(hits, tree);
      expect([p.raised, p.to, raisedLine(p)]).toEqual([false, null, null]);
    }
  });
  it('② a raised pick always has the one line — the kind it is read as', () => {
    for (const [, hits] of mixed) { const p = levelOf(hits, tree); expect(p.raised && raisedLine(p)).toMatch(/^섞여 .+로 봄$/); }
    expect(raisedLine(levelOf([R1, bar('b1')], tree))).toBe('섞여 롤로 봄');
  });
  it('③ once only — to the highest kind PICKED, never above it: rolls + a bar stay rolls, 설비 분석 only through 넘기기 ▸', () => {
    const p = levelOf([R1, R2, bar('b1')], tree); // (the bar's roll is R1: two rolls of one equipment × model)
    expect([p.level, p.to, p.n.roll]).toEqual(['R+', 'roll', 2]);
    expect(analysisCell('eq', p).cell).toBe('up'); // (not 'open': the level raised to does not go on up — §5a rule 3)
    for (const id of ['s7.A', 's7.D', 's7.F', 's7.J']) expect(cellOf(STAGE7.find((r) => r.id === id)!, p).cell).toBe('none');
    // a bar + its own roll: one roll — not the equipment × model, not the equipment
    expect(levelOf([R1, bar('b1')], tree).level).toBe('R1');
    // never above the highest kind picked, whatever is mixed below it
    const rank = ['dataset', 'eq', 'product', 'roll', 'bar'], top: Record<string, Level[]> = { eq: ['E1', 'E+'], product: ['EP', 'P'], roll: ['R1', 'R+'], bar: ['B'] };
    const all = [eq('EQ1'), model('EQ2|CM01'), R3, R4, bar('b1'), bar('b3')];
    for (const a of all) for (const b of all) {
      const k = rank[Math.min(rank.indexOf(a.kind), rank.indexOf(b.kind))];
      expect(top[k]).toContain(levelOf([a, b], tree).level);
    }
  });
  it('reading a raised pick again does not raise it further (the level is of the pick, not of a level)', () => {
    const p = levelOf([R1, R2, bar('b3')], tree), again = levelOf([R1, R2, R4], tree); // (what it was read as)
    expect([again.level, again.raised, again.n.roll]).toEqual([p.level, false, p.n.roll]);
  });
});

describe('the four analyses × the level — NOTE_1128 §2 as written (● open · ○ some · ↑ 넘기기 · – none)', () => {
  beforeAll(() => { REP.on = false; }); afterAll(() => { REP.on = true; }); // (as written: the 성분 바탕 off — rc5 as merged)
  //                         설비  원인  롤   Bar
  const NOTE: Record<LevelRow, string> = {
    D: '● – – –', F: '● ● ○ –', 'E+': '● ● ○ –', E1: '● ● ● –', EP: '↑ ● ● –', P: '● ● ○ –', 'R+': '↑ ● ● –', R1: '↑ ● ● –', 'R+x': '● ● ○ –', B: '↑ ↑ ● ●', // (U-153: 롤 분석 from a bar — read one level up, the pick as it is)
  };
  const M: Record<string, Cell> = { '●': 'open', '○': 'cond', '↑': 'up', '–': 'none' };
  it('ten rows × four = forty cells', () => {
    const want = Object.fromEntries(Object.entries(NOTE).map(([row, s]) => { const [e, c, r, b] = s.split(' ').map((x) => M[x]); return [row, { eq: e, cause: c, roll: r, bar: b }]; }));
    expect(ANALYSIS).toEqual(want);
    expect(Object.values(ANALYSIS).reduce((n, r) => n + Object.keys(r).length, 0)).toBe(40);
  });
  it('an analysis at a level: ○ is open (some of its windows) · ↑ and – carry why', () => {
    expect(analysisCell('roll', levelOf([eq('EQ1'), eq('EQ2')], tree))).toEqual({ cell: 'open', why: null });
    expect(say(analysisCell('eq', levelOf([R1], tree)).why)).toBe('넘기기 ▸ 에서 엽니다 — 대상이 위 레벨로 바뀝니다');
    expect(say(analysisCell('bar', levelOf([R1], tree)).why)).toBe('bar 를 고르세요');
    expect(analysisCell('eq', levelOf([R1, R3], tree)).cell).toBe('open'); // (mixed rolls: their equipments compared)
  });
});

describe('row = kind — PRECHECK_7 §5a as written', () => {
  beforeAll(() => { REP.on = false; }); afterAll(() => { REP.on = true; }); // (as written: the 성분 바탕 off — rc5 as merged)
  // the table read down its columns (D · F share one), a row a letter: A B C D E F G H I I′ J K
  const COLS: Record<Level, string> = {
    D: '●●●●●●✕✕✕●●●✕', F: '●●●●●●✕✕●●●●✕', 'E+': '●○●●●●✕✕●●●●✕', E1: '✕✕●✕●✕●●●●✕●✕', P: '●○●●●●✕✕●●●●✕',
    EP: '✕✕●✕●✕●●●●✕●✕', 'R+': '✕✕●✕●✕○✕●●✕●●', R1: '✕✕✕✕●✕✕✕●✕✕●●', B: '✕✕✕✕✕✕✕✕↑✕✕●●', // (차례 7 걸음 4: + s7.R)
  };
  const M: Record<string, Cell> = { '●': 'open', '○': 'cond', '✕': 'none', '↑': 'up' }; // (U-178: s7.I at B — 넘기기)
  it('7단계\'s thirteen, as places — 13 × 9 cells (차례 7 걸음 4: + s7.R 맥락 얹기)', () => {
    expect(STAGE7.map((r) => r.id)).toEqual(['s7.A', 's7.B', 's7.C', 's7.D', 's7.E', 's7.F', 's7.G', 's7.H', 's7.I', 's7.I2', 's7.J', 's7.K', 's7.R']);
    for (const l of LEVELS) expect([l, STAGE7.map((r) => r.cells[l])]).toEqual([l, [...COLS[l]].map((x) => M[x])]);
    expect(STAGE7.every((r) => r.slot)).toBe(true);
  });
  it('every ○ has its condition, and only a ○ has one · names · points · notes are words', () => {
    for (const r of [...STAGE7, ...kindRows(KINDS.list)]) for (const l of LEVELS) expect([r.id, l, !!r.cond?.[l]]).toEqual([r.id, l, r.cells[l] === 'cond']);
    for (const r of STAGE7) for (const k of [`baro.level.${r.id}`, r.point!, ...(r.note ? [r.note] : [])]) expect(t(k)).not.toContain('⟨');
  });
  it('the fewest of each (carried for the window — a level that fits with too few opens: rule 4)', () => {
    expect(Object.fromEntries(STAGE7.filter((r) => r.min).map((r) => [r.id, r.min!.map((m) => `${m.of} ${m.n}`).join(' · ')]))).toEqual({
      's7.A': 'eq 2', 's7.B': 'eq 2 · model 2', 's7.C': 'roll 3', 's7.D': 'eq 3', 's7.F': 'eq 2', 's7.G': 'roll 8', 's7.H': 'roll 3', 's7.I2': 'roll 5', 's7.J': 'eq 2', 's7.K': 'point 8',
    });
    // two equipments at D 설비 순위 (three wanted): the level fits — open
    expect(cellOf(STAGE7.find((r) => r.id === 's7.D')!, levelOf([eq('EQ1'), eq('EQ2')], tree)).cell).toBe('open');
  });
  it('the window kinds there are: every 롤 분석 · Bar 분석 kind one row (by its unit, not counted by hand)', () => {
    const rows = kindRows(KINDS.list), of = (a: Analysis) => rows.filter((r) => r.of === a).map((r) => r.id);
    expect(of('roll')).toEqual(KINDS.list.filter((k) => k.unit === 'baro-unit-roll').map((k) => k.id));
    expect(of('bar')).toEqual(KINDS.list.filter((k) => k.unit === 'baro-unit-bar').map((k) => k.id));
    expect([of('bar').length, rows.length]).toEqual([9, KINDS.list.length]);
    // Bar 분석: a bar picked only · the roll matrix: many on one sheet · the others: one equipment × model
    for (const r of rows.filter((x) => x.of === 'bar')) expect(LEVELS.filter((l) => r.cells[l] !== 'none')).toEqual(['B']);
    expect(LEVELS.map((l) => rows.find((r) => r.id === 'rollmatrix')!.cells[l])).toEqual(['none', 'open', 'open', 'open', 'open', 'open', 'open', 'open', 'open']);
    for (const r of rows.filter((x) => x.of === 'roll' && x.id !== 'rollmatrix' && x.id !== 'whatif' && x.id !== 'impact')) expect([r.id, LEVELS.map((l) => r.cells[l])]).toEqual([r.id, ['none', 'cond', 'cond', 'cond', 'cond', 'open', 'cond', 'open', 'open']]); // (S7-57d · U-166: E+ by n too) // (만약 보기: its own row — below)
  });
  it('a kind\'s row agrees with its analysis\'s row: no kind opens where the analysis has no line', () => {
    for (const r of kindRows(KINDS.list)) for (const l of LEVELS) if (ANALYSIS[l][r.of] === 'none') expect([r.id, l, r.cells[l]]).toEqual([r.id, l, 'none']);
  });
});

describe('the two small rules of 롤 분석 (걸음 0 §2 · §10 물음 2 · 3)', () => {
  const rows = kindRows(KINDS.list), fprun = rows.find((r) => r.id === 'fprun')!, matrix = rows.find((r) => r.id === 'rollmatrix')!;
  it('an equipment: its one model → all · several (U-166 · S7-57d) → split, a window each (the roll matrix: whole)', () => {
    expect(cellOf(fprun, levelOf([eq('EQ2')], tree))).toEqual({ cell: 'open', why: null });
    const many = cellOf(fprun, levelOf([eq('EQ1')], tree));
    expect([many, cellOf(matrix, levelOf([eq('EQ1')], tree)).cell]).toEqual([{ cell: 'open', why: null, side: 2 }, 'open']);
  });
  it('mixed rolls · models: the roll matrix + side by side up to four parts — five: "설비 × 모델 5개 — 넷까지 …" (S7-59 §2 ②)', () => {
    expect(cellOf(fprun, levelOf([R1, R3, R4], tree))).toEqual({ cell: 'open', why: null, side: 3 });
    expect(cellOf(fprun, levelOf([R1, R2], tree))).toEqual({ cell: 'open', why: null }); // (one equipment × model: as it is)
    const five = ['EQ3|CM03', 'EQ4|CM04', 'EQ5|CM05', 'EQ6|CM06', 'EQ7|CM07'].map(model), s = cellOf(fprun, levelOf(five, tree));
    expect([s.cell, say(s.why), cellOf(matrix, levelOf(five, tree)).cell]).toEqual(['none', '설비 × 모델 5개 — 넷까지 나눠 엽니다 · 롤 매트릭스에서 함께 보거나 고른 것을 줄이세요', 'open']);
    expect(cellOf(fprun, levelOf(five.slice(0, 4), tree)).side).toBe(4);
  });
  it('a bar: 롤 분석 opens (U-153 — its roll read) · 설비 분석 ↑ (검토 S7-138 — up any number of levels) · the data set: no line', () => {
    expect([cellOf(fprun, levelOf([bar('b1')], tree)).cell, cellOf(matrix, levelOf([bar('b1')], tree)).cell, cellOf(matrix, levelOf([ref('dataset', ROOT)], tree)).cell]).toEqual(['open', 'open', 'none']);
    expect([analysisCell('roll', levelOf([bar('b1')], tree)).cell, analysisCell('cause', levelOf([bar('b1')], tree)).cell, analysisCell('eq', levelOf([bar('b1')], tree)).cell]).toEqual(['open', 'up', 'up']); // (검토 S7-138: up any number of levels)
  });
});

describe('why it is off — what to pick, one frame (§5a rule 2)', () => {
  it('the words of the table', () => {
    expect(say(whyOff({ how: 'pickMin', what: 'eq', n: 2 }))).toBe('설비를 2 개 이상 고르세요');
    expect(say(whyOff({ how: 'narrow', what: 'model' }))).toBe('제품 모델을 하나로 좁히세요');
    expect(say(whyOff({ how: 'pickOne', what: 'eq' }))).toBe('설비를 하나 고르세요');
    expect(cellOf(STAGE7.find((r) => r.id === 's7.I')!, levelOf([eq('EQ1')], tree)).cell).toBe('open'); // (U-178 · 검토 S7-87d §2-3: an equipment opens 원인 분석 — no '모델 하나로')
    expect(say(cellOf(STAGE7.find((r) => r.id === 's7.G')!, levelOf([R1, R4], tree)).why)).toBe('설비를 하나 고르세요');
  });
  it('every row\'s why — off or its condition not met — ends "…세요" or is its own note; no slot left open', () => {
    const picks = [[ref('dataset', ROOT)], [eq('EQ1')], [eq('EQ1'), eq('EQ2')], [model('EQ1|CM01')], [model('EQ1|CM01'), model('EQ1|CM02')], [R1], [R1, R2], [R1, R3], [bar('b1')]];
    for (const r of [...STAGE7, ...kindRows(KINDS.list)]) for (const hits of picks) {
      const s = cellOf(r, levelOf(hits, tree));
      if (s.cell === 'open') { expect(s.why).toBeNull(); continue; }
      const text = say(s.why);
      expect(text).not.toMatch(/[⟨{]/);
      if (s.cell === 'none') expect(text).toMatch(/세요$/);
    }
  });
});

describe('rc6 걸음 3 — the 성분 바탕 on (걸음 0 §4-1 · 물음 ④)', () => {
  const P = (level: Picked['level'], roll: number, ep = 1): Picked => ({ level, raised: false, to: null, empty: false, mixed: false, n: { eq: 1, model: ep, ep, roll, bar: 0 } as Picked['n'], unknown: 0 });
  it('a Bar kind: ✕ ○ ○ ○ ○ ● ○ ● ● — a roll · a group open (their representative) · the Bar 분석 column the same', () => {
    const r = barRow('bar3d', true);
    expect(LEVELS.map((l) => r.cells[l])).toEqual(['none', 'cond', 'cond', 'cond', 'cond', 'open', 'cond', 'open', 'open']);
    for (const l of LEVELS) if (r.cells[l] !== 'none') expect([l, analysisCell('bar', P(l, 1), true).cell]).toEqual([l, 'open']);
    expect(analysisCell('bar', P('D', 0), true).cell).toBe('none');
  });
  it('rolls: one → its representative · 2 ~ 4 → a window each · 5 → off, said', () => {
    const r = barRow('barlayer', true);
    expect(cellOf(r, P('R+', 3))).toEqual({ cell: 'open', why: null, side: 3 });
    const five = cellOf(r, P('R+', 5));
    expect([five.cell, say(five.why)]).toEqual(['none', '롤을 4 개까지 고르세요 — 지금 5 개']);
    expect(cellOf(r, P('EP', 1)).cell).toBe('open');
    expect(cellOf(r, P('P', 3, 3))).toMatchObject({ cell: 'open', side: 3 }); // (groups: nRule, as the roll windows)
  });
  it('off: a bar only, as before', () => {
    expect(LEVELS.map((l) => barRow('bar3d', false).cells[l])).toEqual(['none', 'none', 'none', 'none', 'none', 'none', 'none', 'none', 'open']);
    expect(analysisCell('bar', P('EP', 1), false).cell).toBe('none');
  });
});


describe('만약 보기 (검토 S7-150 ②): an equipment × model · its rolls · a roll · a bar — never an equipment', () => {
  const w = kindRows(KINDS.list).find((r) => r.id === 'whatif')!;
  it('영향 보기 has the same row', () => expect(kindRows(KINDS.list).find((r) => r.id === 'impact')?.cells).toEqual(w.cells));
  it('no line at an equipment (one model or more) — "제품 모델을 고르세요"; opens at a model of one equipment and its rolls', () => {
    for (const p of [[eq('EQ2')], [eq('EQ1')], [eq('EQ1'), eq('EQ2')]]) { const s = cellOf(w, levelOf(p, tree)); expect([s.cell, say(s.why)]).toEqual(['none', '제품 모델을 고르세요']); }
    expect(cellOf(w, levelOf([model('EQ1|CM01')], tree)).cell).toBe('open');
    expect(cellOf(w, levelOf([R1, R2], tree)).cell).toBe('open');
    expect(cellOf(w, levelOf([R1, R3], tree)).cell).toBe('none'); // (rolls of two models: never split while '시험')
  });
});
