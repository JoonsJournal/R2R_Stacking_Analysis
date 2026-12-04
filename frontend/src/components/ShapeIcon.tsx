import { SHAPE_COLOR, SHAPE_KO } from '../lib/format';
import { useWinWords } from '../lib/winStore';

// Pictograms (side silhouette of the bar) per shape kind — design §8.2 지수 카드 + 형상 유형 아이콘. U-186 ①: the paths live in
// one source (lib/glyphs.ts — set A of the picture letters); this draws them as before.
import { SHAPE_PATHS as PATHS } from '../lib/glyphs';

export function ShapeIcon({ kind, size = 36 }: { kind: string; size?: number }) {
  const w = useWinWords(); // (5단계 차례 2 걸음 13: the name from the terms in a 2판 window — rc8's in the old frame)
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label={w(`baro.shape.${kind}`, {}, SHAPE_KO[kind] ?? kind)}>
      <path d={PATHS[kind] ?? PATHS.normal} fill="none" stroke={SHAPE_COLOR[kind] ?? 'var(--muted)'} strokeWidth={2.5} strokeLinejoin="round" />
    </svg>
  );
}
