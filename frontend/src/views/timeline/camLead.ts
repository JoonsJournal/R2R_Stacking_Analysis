// rc10 N1 (U-187 · 설비 요약 진단 '먼저 움직이는 카메라'): per camera two bars on one 0 ~ 100 % scale — the answer's lead_share
// (dark) and event_share (light). Nothing reckoned: the shares are the answer's · a missing share draws nothing.
export type LeadCam = { cam: string; lead: number; lead_share: number | null; events: number; event_share: number | null };
export type LeadRow = LeadCam & { lw: number; ew: number; top: boolean };

const frac = (v: number | null | undefined) => (v != null && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

/** The rows in the answer's order — bar lengths on [0, w] (one scale for both bars · 100 % = w) · the answer's top marked. */
export function leadRows(cams: LeadCam[] | null | undefined, top: string | null | undefined, w: number): LeadRow[] {
  return (cams ?? []).map((c) => ({ ...c, lw: frac(c.lead_share) * w, ew: frac(c.event_share) * w, top: !!top && c.cam === top }));
}
