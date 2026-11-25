import { SHAPE_COLOR, SHAPE_KO } from '../lib/format';
import { useWinWords } from '../lib/winStore';

// Pictograms (side silhouette of the bar) per shape kind — design §8.2 지수 카드 + 형상 유형 아이콘.
const PATHS: Record<string, string> = {
  normal: 'M12 6 L36 6 L36 42 L12 42 Z',
  tilt: 'M8 42 L30 42 L40 6 L18 6 Z',
  bow: 'M12 42 Q24 24 12 6 L36 6 Q48 24 36 42 Z',
  waist: 'M10 42 Q22 24 10 6 L38 6 Q26 24 38 42 Z',
  barrel: 'M14 42 Q2 24 14 6 L34 6 Q46 24 34 42 Z',
  zigzag: 'M12 42 L36 42 L32 36 L38 30 L32 24 L38 18 L32 12 L36 6 L12 6 L16 12 L10 18 L16 24 L10 30 L16 36 Z',
  twist: 'M12 42 L36 42 L30 6 L18 6 Z M12 42 L30 6 M36 42 L18 6',
  periodic: 'M12 42 Q8 36 12 30 Q16 24 12 18 Q8 12 12 6 L36 6 Q40 12 36 18 Q32 24 36 30 Q40 36 36 42 Z',
  s_shape: 'M10 42 C18 32 6 16 14 6 L38 6 C30 16 42 32 34 42 Z',  // B8: bends one way, then the other
  step: 'M10 42 L10 24 L18 24 L18 6 L42 6 L42 24 L34 24 L34 42 Z',  // B8: a jump at one layer
  kink: 'M12 42 L12 24 L22 6 L42 6 L36 24 L36 42 Z',  // B8: straight, then turns
};

export function ShapeIcon({ kind, size = 36 }: { kind: string; size?: number }) {
  const w = useWinWords(); // (5단계 차례 2 걸음 13: the name from the terms in a 2판 window — rc8's in the old frame)
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label={w(`baro.shape.${kind}`, {}, SHAPE_KO[kind] ?? kind)}>
      <path d={PATHS[kind] ?? PATHS.normal} fill="none" stroke={SHAPE_COLOR[kind] ?? 'var(--muted)'} strokeWidth={2.5} strokeLinejoin="round" />
    </svg>
  );
}
