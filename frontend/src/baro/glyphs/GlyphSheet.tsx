// U-186 ① (걸음 0 §5 ③): one sheet of the four sets × 16 · 24 · 48 px — `?glyphsheet=1` (dark · light by `&theme=light`); the
// check takes its picture. Each glyph with its name (the terms) · modes at the three levels.
import { t } from '../../core/terms';
import { Glyph } from './Glyph';
import { GLYPH_KEYS, type GlyphSet } from '../../lib/glyphs';

const SETS: GlyphSet[] = ['shape', 'mode', 'ph', 'solid'];
export function GlyphSheet() {
  return (
    <div data-testid="glyph-sheet" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10, fontSize: 12 }}>
      {SETS.map((s) => (
        <section key={s} data-set={s}>
          <div style={{ fontWeight: 700, margin: '4px 0' }}>{s}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {GLYPH_KEYS[s].map((k) => (
              <div key={k} style={{ width: 120, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'flex-end' }}>
                  <Glyph set={s} k={k} size={16} /><Glyph set={s} k={k} size={24} /><Glyph set={s} k={k} size={48} />
                </div>
                {(s === 'mode' || s === 'solid') && <div style={{ display: 'flex', gap: 4 }}><Glyph set={s} k={k} size={24} level={1} /><Glyph set={s} k={k} size={24} level={3} pct={95} /></div>}
                <div style={{ textAlign: 'center' }}>{t(`baro.glyph.${s}.${k}`)}</div>
              </div>))}
          </div>
        </section>))}
    </div>
  );
}
