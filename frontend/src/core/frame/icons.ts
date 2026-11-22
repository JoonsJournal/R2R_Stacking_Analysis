// The icon registry (docs/v070/ui/UI_03): one 24 grid, one stroke, currentColor. Core does not own a process's drawings.
export type Glyph = { viewBox: string; body: string };
export const glyphs = new Map<string, Glyph>();

export function registerIcons(add: Record<string, Glyph>): void {
  for (const [k, v] of Object.entries(add)) glyphs.set(k, v);
}
