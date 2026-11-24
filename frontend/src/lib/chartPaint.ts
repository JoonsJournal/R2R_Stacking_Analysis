// The colour and text-size step for drawing parts (docs/v070/arch/ARCH_05 6.9 ⑥-가 · review S2-26 · S3-2 어긋남 바).
// A drawing part asks for a colour by name, giving the old expression too: with no provider (the old frame) the old
// expression is used as it was — the old frame's picture cannot change. The new frame provides names (core/style).
// The old frame never imports core; the composition passes core's colour function in through this context.
import { createContext, useContext, useMemo } from 'react';

export type Paint = {
  /** A colour by name (the theme's value). */
  color: (name: string) => string;
  /** Canvas text size by name: 'tick' (scales, units) · 'label' (names on a chart). */
  size: (role: 'tick' | 'label') => number;
  /** The canvas font family. */
  family: string;
  /** 'old': the colours by name but the old sizes and layout (review S4-23 — the 2판 window's light theme is rc8's light
   *  picture); 'new' (none): the new frame's sizes and rules. */
  look?: 'new' | 'old';
};

const PaintContext = createContext<Paint | null>(null);
export const PaintProvider = PaintContext.Provider;

/** pc(name, old) — the named colour in the new frame, `old` in the old frame. pf(role, oldPx, weight?) — a canvas font. */
export function usePaint() {
  const p = useContext(PaintContext);
  return useMemo(() => ({
    pc: (name: string, old: string): string => (p ? p.color(name) : old),
    pf: (role: 'tick' | 'label', old: string): string => (p && p.look !== 'old' ? old.replace(/\d+px\s+[^,]+(,.*)?$/, `${p.size(role)}px ${p.family}`) : old),
    /** An SVG text size: the frame's step in the new look, `old` otherwise (차례 1 걸음 12 — ④ FP 차트). */
    ps: (role: 'tick' | 'label', old: number): number => (p && p.look !== 'old' ? p.size(role) : old),
    on: !!p && p.look !== 'old',
  }), [p]);
}
