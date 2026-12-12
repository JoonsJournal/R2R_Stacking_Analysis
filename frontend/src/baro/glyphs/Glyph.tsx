// U-186 ① (걸음 0 §2): one glyph drawn — the marks of glyphs.ts in the theme's colours (actual = the text colour · design · hidden
// edges = muted, dashed · hit = the warning token · fill = the accent's wash) · the stroke by the drawn size · a five-cell
// gauge under it when a percentile is given · role="img" with its name · the tooltip = name + one line (the terms — three
// languages · the field's terms.json lays over them).
import { color } from '../../core/style/theme';
import { t } from '../../core/terms';
import { gaugeOf, glyphMarks, levelOf, strokeFor, type GlyphSet, type Level, type Mark } from '../../lib/glyphs';

export function Glyph({ set, k, size = 24, level, pct, sign = 1, tone = 'plain', title = true, gauge }: {
  set: GlyphSet; k: string; size?: number; level?: Level; pct?: number | null; sign?: 1 | -1; tone?: 'plain' | 'hit'; title?: boolean; gauge?: number; // (gauge: the cells given — S7-191 §2 the 만약 보기 pair: cells = the level)
}) {
  const marks = glyphMarks(set, k, level ?? levelOf(pct), sign);
  if (!marks) return null;
  const sw = strokeFor(size), g = gauge ?? gaugeOf(pct);
  const name = t(`baro.glyph.${set}.${k}`), tip = t(`baro.glyph.${set}.${k}.tip`);
  const ink = tone === 'hit' ? color('status-warn') : 'currentColor';
  const style = (m: Mark) => (m.role === 'design' ? { stroke: color('text-3'), strokeWidth: sw * 0.6, strokeDasharray: '3 3', fill: 'none' }
    : m.role === 'hit' ? { stroke: color('status-warn'), strokeWidth: sw, fill: m.k === 'circle' ? color('status-warn') : 'none' }
    : m.role === 'fill' ? { stroke: 'none', fill: color('accent'), fillOpacity: 0.22 }
    : { stroke: ink, strokeWidth: sw, fill: 'none' });
  const H = g == null ? size : Math.round((size * 56) / 48); // (the gauge under it — the 48 grid grows to 56)
  return (
    <svg width={size} height={H} viewBox={`0 0 48 ${g == null ? 48 : 56}`} role="img" aria-label={name} data-testid="glyph" data-set={set} data-k={k} data-level={level ?? levelOf(pct)}
      style={{ display: 'inline-block', verticalAlign: 'middle', flex: `0 0 ${size}px` }} strokeLinecap="round" strokeLinejoin="round">
      {title && <title>{`${name} — ${tip}`}</title>}
      {marks.map((m, i) => (m.k === 'path' ? <path key={i} d={m.d} {...style(m)} />
        : m.k === 'circle' ? <circle key={i} cx={m.cx} cy={m.cy} r={m.r} {...style(m)} />
        : <polygon key={i} points={m.pts.map((p) => p.join(',')).join(' ')} {...style(m)} />))}
      {g != null && [0, 1, 2, 3, 4].map((i) => <rect key={`g${i}`} data-testid="glyph-gauge" data-on={i < g ? 1 : 0} x={4 + i * 8.4} y={50} width={6.4} height={5} rx={1}
        fill={i < g ? ink : 'none'} stroke={ink} strokeWidth={0.8} strokeOpacity={i < g ? 1 : 0.4} />)}
    </svg>
  );
}
