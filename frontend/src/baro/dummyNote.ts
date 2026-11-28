// 6단계 3D ⑨ (PRECHECK_6 §3 ⑨ — v0.7.0: the 3D draws the product layers only): a bar with n dummy layers (U-133 — the
// receiving side split them off) says so in the window's head — "더미 n 층 · 층 번호는 n+1 부터" (the machine's numbers, as
// the layer names elsewhere — lib/layerName). None when the bar has none.
export const dummyNote = (n: number | null | undefined): { n: number; from: number } | null => (n && n > 0 ? { n, from: n + 1 } : null);
