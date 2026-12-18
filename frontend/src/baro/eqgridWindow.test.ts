// 7단계 차례 1 걸음 4-2 — the equipment × model grid window (S7_차례1_걸음4_걸음0 §1 · §3 · S7-30 §3): two kinds, one body —
// the colour they open with (현상 지도 B · rc8's MARGIN middle) · colour → the question (map B · quality) and its address ·
// the tooltip by colour (short never a value) · both open at s7.A with the data set whole · a column narrows the models only.
import { afterEach, describe, expect, it, vi } from 'vitest';
import './terms';
import { KINDS } from './kinds';
import { cellOf, kindRows } from './levels';
import { colourOf, EQCOMPARE_OPTIONS, EQMAPB_OPTIONS, gridView } from './eqgridOptions';
import { gridTip } from './eqgridBody';
import { EQVIEW_QUALITY, mapQuestion, qualityQuestion } from './eqview/question';
import { BaroTree } from './tree';
import { filterCommands } from './filterCommands';

afterEach(() => { vi.unstubAllGlobals(); });
const picked = (level: string) => ({ level, n: { eq: 2, model: 2, roll: 0, bar: 0 }, empty: false }) as never;

describe('the grid window', () => {
  it('S8-24 §4: map B takes the colour only from map A (not 설비 × 모델 비교\'s quality colour)', () => {
    expect(KINDS.get('eqmapb')?.carry).toEqual(['colour']);
    expect(KINDS.get('eqmapb')?.carryFrom).toEqual(['eqmap']);
  });
  it('two kinds, one body: the colour they open with · an unknown colour → the kind\'s first', () => {
    expect(EQMAPB_OPTIONS.find((o) => o.key === 'colour')!.initial).toBe('settle');
    expect(EQCOMPARE_OPTIONS.find((o) => o.key === 'colour')!.initial).toBe('q.mid'); // (S7-30 §3 ③)
    expect(colourOf({}, 'q.mid')).toEqual({ k: 'q', metric: 'mid' });
    expect(colourOf({ colour: 'radius' }, 'q.mid')).toEqual({ k: 'ph', ph: 'radius' });
    expect(colourOf({ colour: 'other' }, 'settle')).toEqual({ k: 'ph', ph: 'settle' }); // ('other' is map A's only)
    expect(gridView({}).keepCols).toBe(false); // (models: their own order)
  });
  it('the colour → the question · the quality address (the target\'s condition as the map\'s)', () => {
    const f = { only: { model: ['M2'] }, period: ['2026-11-02', '2026-11-03'] as [string, string] };
    const m = mapQuestion('ds', 'ok|whole|', f, { kind: 'B', ph: 'radius' }), q = qualityQuestion('ds', 'ok|whole|', f, 'c');
    expect(q.cond).toEqual(m.cond);
    expect(q).toMatchObject({ what: 'eqview.quality', opt: { metric: 'c' } });
    expect(EQVIEW_QUALITY.url(q, 'grid')).toBe('/eqview/quality?metric=c&models=M2&from=2026-11-02T00%3A00%3A00&to=2026-11-03T23%3A59%3A59'); // (periodOf's wall clock)
    expect(EQVIEW_QUALITY.prepare).toBeUndefined();
  });
  it('the tooltip by colour — a share with its interval · the MARGIN middle · short says its count only', () => {
    const r = { id: 'EQ01' }, c = { id: 'M2' };
    const mid = gridTip({ k: 'q', metric: 'mid' }, r, c, { state: 'some', n: 60, v: 94.5, trend: false, rolls: 6 } as never);
    expect(mid).toEqual(['EQ01 · M2', 'MARGIN 가운데(모델 섞임을 뺀 것) 94.50', 'bar 60개 · 롤 6개']);
    const share = gridTip({ k: 'q', metric: 'c' }, r, c, { state: 'some', n: 20, hit: 5, v: 0.25, lo: 0.11, hi: 0.47, trend: true, rolls: 3 } as never);
    expect(share[1]).toBe('C 이하 비율 5 / 20 bar = 25 %');
    expect(share[share.length - 1]).toContain('경향만');
    const short = gridTip({ k: 'q', metric: 'c' }, r, c, { state: 'short', n: 9, rolls: 1 } as never);
    expect(short.join(' ')).toContain('표본 모자람');
    expect(short.join(' ')).not.toContain('%');
    expect(gridTip({ k: 'ph', ph: 'radius' }, r, c, { state: 'some', n: 8, seen: 6, hit: 3, v: 0.5, lo: 0.19, hi: 0.81 })[1]).toContain('간격 변화');
  });
  it('both kinds: the data set whole when nothing is picked · level s7.A (one equipment off · two open)', () => {
    const rows = kindRows(KINDS.list);
    for (const id of ['eqmapb', 'eqcompare']) {
      const k = KINDS.list.find((x) => x.id === id)!;
      expect(k.takes).toMatchObject({ unit: 'eq', empty: 'root' });
      expect(k.done).toBe(true); // (차례 1 끝 — S7-34 §1)
      const row = rows.find((x) => x.id === id)!;
      expect(cellOf(row, picked('E+')).cell).toBe('open');
      expect(cellOf(row, picked('E1')).cell).toBe('none');
    }
  });
  it('a column narrows the models only (equipment kept) · leaving none is off', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, status: 200, json: async () => (url.includes('/q/roots/') ? { state: 'ready' }
      : { n_rolls: 2, equipments: [{ equip: 'EQ1', n_bars: 2, products: [{ product: 'M1', n_bars: 1, rolls: [{ roll: 'R1', n_bars: 1, n_all: 1, worst: 'A', start: '2026-11-01T00:00:00' }] },
        { product: 'M2', n_bars: 1, rolls: [{ roll: 'R2', n_bars: 1, n_all: 1, worst: 'A', start: '2026-11-02T00:00:00' }] }] }] }) }) as Response));
    const tree = new BaroTree('/api', () => 'w1', 1000);
    tree.loadOf(tree.rootRef('ds1'));
    await vi.waitFor(() => expect(tree.loadOf(tree.rootRef('ds1')).state).toBe('ready'));
    const cmds = filterCommands(tree), got: unknown[] = [];
    const col = (m: string) => ({ root: 'ds1', kind: 'model', id: `*|${m}` });
    const c = (fence: unknown, hits: unknown[]) => ({ win: 'w1', members: [], fence, setFence: (f: unknown) => got.push(f), hit: hits[0], hits, place: 'mcol' }) as never;
    const only = cmds.find((x) => x.id === 'baro.filter.modelOnly')!, out = cmds.find((x) => x.id === 'baro.filter.modelOut')!;
    expect(only.place?.at).toEqual(['mcol']); // (a grid's model column — its own place)
    only.run!(c({ only: { eq: ['EQ1'] } }, [col('M2')]));
    out.run!(c({}, [col('M1')]));
    expect(got).toEqual([{ only: { eq: ['EQ1'], model: ['M2'] } }, { only: { model: ['M2'] } }]);
    expect(out.when!(c({}, [col('M1'), col('M2')]))).toBe('baro.off.nothingLeft');
  });
});

// 검토 S7-34 §1-2: the MARGIN middle's scale — rc8's lowest ~ highest, widened about its centre when narrower than MID_SPAN.
import { MID_SPAN, midScale } from './eqgridBody';
describe('midScale', () => {
  it('keeps a wide span · widens a narrow one about its centre', () => {
    expect(midScale(90, 96)).toEqual({ lo: 90, hi: 96, flip: true });
    const s = midScale(94.76, 95.44);
    expect(s.hi - s.lo).toBeCloseTo(MID_SPAN, 9);
    expect((s.hi + s.lo) / 2).toBeCloseTo(95.1, 9);
  });
});
