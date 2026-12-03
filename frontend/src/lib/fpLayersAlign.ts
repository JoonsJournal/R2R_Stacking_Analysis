// Review S7-85b §2-3: /fp-layers gives `cams` from the first bar, and each bar's arrays in that bar's own cameras
// (`channels` — one may be missing, the order may differ). Every reader indexes a bar by the place in `cams`, so the
// answer is aligned once where it arrives: each bar's arrays re-ordered to `cams` by name, a camera the bar lacks → null.
// An older answer (no per-bar names) is returned as it is.
import type { FpLayers, FpLayersBar } from '../api';

type Grid = (number | null)[][][];
type Pairs = (number | null)[][];

export function alignCams(d: FpLayers): FpLayers {
  const names = d.cams.map((c) => c.name);
  let changed = false;
  const bars = d.bars.map((b): FpLayersBar => {
    const own = (b as FpLayersBar & { channels?: string[] }).channels;
    if (!own || (own.length === names.length && own.every((n, i) => n === names[i]))) return b;
    changed = true;
    const at = names.map((n) => own.indexOf(n));
    const grid = (g: Grid): Grid => g.map((layer) => at.map((j) => (j >= 0 && layer?.[j] ? layer[j] : [null, null])));
    const pairs = (p: Pairs): Pairs => at.map((j) => (j >= 0 && p?.[j] ? p[j] : [null, null]));
    return { ...b, raw: grid(b.raw), actual: grid(b.actual), rel: grid(b.rel), datum_odd: pairs(b.datum_odd), datum_even: pairs(b.datum_even), channels: names } as FpLayersBar;
  });
  return changed ? { ...d, bars } : d;
}
