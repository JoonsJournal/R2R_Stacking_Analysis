// U-186 ① (걸음 0 §5 ①): every key of the code has its glyph and its words in three languages — the modes (order7's sub · the
// animation's eight) · the map's seven phenomena · rc8's eleven shapes · the shape-index cards' twelve and normal; one source
// for rc8's ShapeIcon too; the level and the gauge by the percentile.
import { describe, expect, it } from 'vitest';
import { GLYPH_KEYS, glyphMarks, gaugeOf, levelOf, SHAPE_PATHS } from '../../lib/glyphs';
import { _forTests } from './glyphTerms';
import { PH_B } from '../eqgridOptions';
import { HEAT_OPTIONS } from '../order7Options';
import { SHAPE_KO } from '../../lib/format';

describe('the picture letters (U-186 ①)', () => {
  it('the keys are the code\'s, one to one', () => {
    const sub = HEAT_OPTIONS.find((o) => o.key === 'sub')!.values!.map((v) => v.id); // (the layer heat map's modes — the same eight as the animation)
    expect(GLYPH_KEYS.mode).toEqual([...sub, 'Ax', 'By']); // (검토 S7-112 ①: + Sankey A's own two — the code's keys)
    expect([...GLYPH_KEYS.ph].sort()).toEqual([...PH_B].sort());
    expect([...GLYPH_KEYS.shape].sort()).toEqual(Object.keys(SHAPE_KO).filter((k) => k !== 'mixed').sort());
    expect(GLYPH_KEYS.solid).toHaveLength(13);
  });
  it('every glyph draws and has a name and a line in three languages', () => {
    for (const [set, keys] of Object.entries(GLYPH_KEYS)) for (const k of keys) {
      expect(glyphMarks(set as never, k)?.length ?? 0).toBeGreaterThan(0);
      for (const d of [_forTests.KO, _forTests.EN, _forTests.ZH]) expect(d[set][k]?.[0] && d[set][k]?.[1]).toBeTruthy();
    }
    expect(glyphMarks('mode', 'nope')).toBeNull();
  });
  it('the level and the gauge from a percentile', () => {
    expect([levelOf(30), levelOf(75), levelOf(95), levelOf(null)]).toEqual([1, 2, 3, 2]);
    expect([gaugeOf(1), gaugeOf(41), gaugeOf(100), gaugeOf(undefined)]).toEqual([1, 3, 5, null]);
    expect(SHAPE_PATHS.tilt).toMatch(/^M8 42/);
  });
});

import { glyphRow } from '../barIndexBody';
describe('the shape indices as 3D letters (U-186 ① #4)', () => {
  it('the stems map · the highest percentile kept · the sign of a profile · by percentile', () => {
    const r = glyphRow([{ key: 'tilt_x_um_per_layer', value: 1, pct: 40 }, { key: 'tilt_y_um_per_layer', value: 1, pct: 92 }, { key: 'scale_profile_um', value: -3, pct: 70, out: true },
      { key: 'parity_offset_error_um', value: 1, pct: 99 }]);
    expect(r.map((x) => [x.k, x.pct, x.sign, x.out])).toEqual([['tilt', 92, 1, false], ['scale_profile', 70, -1, true]]);
  });
});
