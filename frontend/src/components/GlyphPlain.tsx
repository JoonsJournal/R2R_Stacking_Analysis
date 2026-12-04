// U-186 ① (걸음 0 §4 #2 · #3): the picture letter in the old frame's views (no core there — L-3): the same marks (lib/glyphs) ·
// the words through the window's terms (useWinWords — three languages in a 2판 window) · plain colours (the text colour ·
// a muted grey · the warning orange).
import { useWinWords } from '../lib/winStore';
import { glyphMarks, strokeFor, type GlyphSet, type Level, type Mark } from '../lib/glyphs';

export function GlyphPlain({ set, k, size = 24, level = 2, name }: { set: GlyphSet; k: string; size?: number; level?: Level; name?: string }) {
  const w = useWinWords();
  const marks = glyphMarks(set, k, level);
  if (!marks) return null;
  const sw = strokeFor(size), label = name ?? w(`baro.glyph.${set}.${k}`, {}, k), tip = w(`baro.glyph.${set}.${k}.tip`, {}, '');
  const style = (m: Mark) => (m.role === 'design' ? { stroke: '#8A93A0', strokeWidth: sw * 0.6, strokeDasharray: '3 3', fill: 'none' }
    : m.role === 'hit' ? { stroke: '#C2410C', strokeWidth: sw, fill: m.k === 'circle' ? '#C2410C' : 'none' }
    : m.role === 'fill' ? { stroke: 'none', fill: 'currentColor', fillOpacity: 0.22 }
    : { stroke: 'currentColor', strokeWidth: sw, fill: 'none' });
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label={label} data-testid="glyph" data-set={set} data-k={k}
      style={{ display: 'inline-block', verticalAlign: 'middle', flex: `0 0 ${size}px` }} strokeLinecap="round" strokeLinejoin="round">
      <title>{tip ? `${label} — ${tip}` : label}</title>
      {marks.map((m, i) => (m.k === 'path' ? <path key={i} d={m.d} {...style(m)} />
        : m.k === 'circle' ? <circle key={i} cx={m.cx} cy={m.cy} r={m.r} {...style(m)} />
        : <polygon key={i} points={m.pts.map((p) => p.join(',')).join(' ')} {...style(m)} />))}
    </svg>
  );
}
