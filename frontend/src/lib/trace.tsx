// 걸음 0 S7 사행 · 변하는 모양 §C (자취 부품): one plate of a film strip, as the three cards draw it — the place in design (dotted) ·
// the actual (solid) · what went out of the dotted one orange · what it left blue · a small arrow from the design's centre (or the
// edge that grew) to the actual's · the label and the µm under it. Pixels in (the caller's exaggeration already applied). Old frame
// safe (no core here); the animation window may take it later (rc6).
import type { ReactNode } from 'react';

const OR = (a: number) => `rgba(234,88,12,${a})`, BL = (a: number) => `rgba(59,130,246,${a})`, GREY = (a: number) => `rgba(154,160,166,${a})`;
type Box = { x: number; y: number; w: number; h: number };

/** a \ b as up to four boxes (both axis-aligned). */
export function minus(a: Box, b: Box): Box[] {
  const ax2 = a.x + a.w, ay2 = a.y + a.h, bx2 = b.x + b.w, by2 = b.y + b.h, out: Box[] = [];
  if (bx2 <= a.x || b.x >= ax2 || by2 <= a.y || b.y >= ay2) return a.w > 0 && a.h > 0 ? [a] : [];
  if (b.y > a.y) out.push({ x: a.x, y: a.y, w: a.w, h: b.y - a.y });
  if (by2 < ay2) out.push({ x: a.x, y: by2, w: a.w, h: ay2 - by2 });
  const y1 = Math.max(a.y, b.y), y2 = Math.min(ay2, by2);
  if (b.x > a.x) out.push({ x: a.x, y: y1, w: b.x - a.x, h: y2 - y1 });
  if (bx2 < ax2) out.push({ x: bx2, y: y1, w: ax2 - bx2, h: y2 - y1 });
  return out.filter((r) => r.w > 0.2 && r.h > 0.2);
}

export type PlateSpec = {
  x0: number; y0: number; B: number; // the design's square (top-left · side)
  tx?: number; ty?: number; // the actual moved right · up (px)
  gw?: number; gh?: number; // the actual grown across · up and down (px, both sides together)
  grey?: boolean; arrow?: boolean; fills?: { out: string; left: string } /* (S7-191 ② -1: the plate card's own fills) */; edge?: string /* (S7-194 §3: the frame's colour — 판 4: before settling orange) */; under?: number /* (the label's line below the square — room for a growth) */; label?: ReactNode; sub?: ReactNode; testid?: string; subTestid?: string;
};

export function TracePlate({ x0, y0, B, tx = 0, ty = 0, gw = 0, gh = 0, grey, arrow = true, fills, edge, under, label, sub, testid, subTestid }: PlateSpec) {
  const base: Box = { x: x0, y: y0, w: B, h: B };
  const act: Box = { x: x0 + tx - gw / 2, y: y0 - ty - gh / 2, w: Math.max(2, B + gw), h: Math.max(2, B + gh) };
  const col = edge ?? (grey ? GREY(0.9) : 'currentColor'), outF = grey ? GREY(0.3) : fills?.out ?? OR(0.35), leftF = grey ? GREY(0.15) : fills?.left ?? BL(0.3);
  const cx0 = x0 + B / 2, cy0 = y0 + B / 2;
  // (the arrow: a move — centre to centre; a growth alone — the edge that grew)
  const [ax, ay, ex, ey] = tx || ty ? [cx0, cy0, act.x + act.w / 2, act.y + act.h / 2] : gw ? [x0 + B, cy0, act.x + act.w, cy0] : [cx0, y0, cx0, act.y];
  const len = Math.hypot(ex - ax, ey - ay), ux = len ? (ex - ax) / len : 0, uy = len ? (ey - ay) / len : 0, ac = grey ? GREY(0.9) : OR(0.95);
  return (
    <g data-testid={testid}>
      {minus(act, base).map((r, i) => <rect key={`o${i}`} x={r.x} y={r.y} width={r.w} height={r.h} fill={outF} />)}
      {minus(base, act).map((r, i) => <rect key={`l${i}`} x={r.x} y={r.y} width={r.w} height={r.h} fill={leftF} />)}
      <rect x={x0} y={y0} width={B} height={B} fill="none" stroke="currentColor" strokeOpacity={0.45} strokeDasharray="3 3" />
      <rect x={act.x} y={act.y} width={act.w} height={act.h} fill="none" stroke={col} strokeWidth={1.4} />
      {arrow && len >= 3 && <><line x1={ax} y1={ay} x2={ex - ux * 3} y2={ey - uy * 3} stroke={ac} strokeWidth={1.5} />
        <path d={`M${ex},${ey} L${ex - ux * 5 - uy * 3},${ey - uy * 5 + ux * 3} L${ex - ux * 5 + uy * 3},${ey - uy * 5 - ux * 3} Z`} fill={ac} /></>}
      {label != null && <text x={cx0} y={y0 + B + (under ?? B / 4 + 12)} fontSize={11} textAnchor="middle" fill="currentColor">{label}</text>}
      {sub != null && <text x={cx0} y={y0 + B + (under ?? B / 4 + 12) + 13} fontSize={9.5} textAnchor="middle" fill="currentColor" fillOpacity={0.75} data-testid={subTestid}>{sub}</text>}
    </g>
  );
}
