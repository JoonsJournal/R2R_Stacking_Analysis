// 검토 S8-8 R-5 (field 12/15: in Chrome the animation went white and the browser turned its graphics acceleration off — not in
// Edge, not in 0.6.0 rc8): the animation's safe mode and the switches the floor can tell the cause apart with.
//  - safe mode (CPU): the animation's canvas made with willReadFrequently — the browser draws it in memory, not on the GPU.
//    On at first only when this PC's switch says so (설정 › 현장 카드 줄 · '애니메이션 안전 모드(CPU)') — or after the canvas
//    was lost once (the window then makes a new canvas in safe mode and says so).
//  - ?animdbg=cpu,fps15,nosend,noink,nokeep,scale1 on the address (no button — CHECK_rc8 F1215 has the table): safe mode ·
//    at most 15 draws a second · no play place sent to the other windows · the colours baked as in 0.6 · no canvasKeep ·
//    scale 1 (the screen's pixel ratio not used).
export const ANIM_SAFE_KEY = 'anda.baro.animSafe';

export function animSafeOn(): boolean {
  try { return localStorage.getItem(ANIM_SAFE_KEY) === '1'; } catch { return false; }
}
export function setAnimSafe(on: boolean): void {
  try { if (on) localStorage.setItem(ANIM_SAFE_KEY, '1'); else localStorage.removeItem(ANIM_SAFE_KEY); } catch { /* the browser's own */ }
}

export type AnimDbg = 'cpu' | 'fps15' | 'nosend' | 'noink' | 'nokeep' | 'scale1';
const KNOWN: AnimDbg[] = ['cpu', 'fps15', 'nosend', 'noink', 'nokeep', 'scale1'];

/** The address's ?animdbg= switches (unknown words left out). */
export function animDbg(search: string = typeof location === 'undefined' ? '' : location.search): Set<AnimDbg> {
  try {
    const v = new URLSearchParams(search).get('animdbg') ?? '';
    return new Set(v.split(',').map((x) => x.trim()).filter((x): x is AnimDbg => (KNOWN as string[]).includes(x)));
  } catch { return new Set(); }
}

/** The 2D context the animation draws with: in safe mode a CPU canvas (willReadFrequently — set on the canvas's first ask). */
export function animContext(c: HTMLCanvasElement, safe: boolean): CanvasRenderingContext2D | null {
  return safe ? c.getContext('2d', { willReadFrequently: true }) : c.getContext('2d');
}

/** A draw's key: the same key as the last draw (and nothing else asked for it) → nothing is drawn. */
export function drawKey(p: number, W: number, H: number, v: { factor: number; zoom: number; tx: number; ty: number }, W2 = 0, H2 = 0): string {
  return `${Math.round(p * 1000)}|${W}x${H}|${W2}x${H2}|${v.factor}|${v.zoom}|${v.tx}|${v.ty}`;
}
