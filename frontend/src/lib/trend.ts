// ④ 추세 띠 (PLAN bar 1.2 · 1.3 · 1.5, T2 · T3 · T5): the six lanes of the trend rail, how a segment is drawn, the
// layer display a chosen segment sets (and gives back), and the segments over the same layers on other lanes.
import type { TrendSegment } from '../api';
import type { SectionMode, SelSeg } from '../store';
import { fmt } from './format';
import { L } from './labels';

export interface Lane { metric: string; head: string; sub: string; cols: string[] } // cols: the profile columns it explains
export const LANES: Lane[] = [
  { metric: 'tilt_md', head: 'T', sub: 'md', cols: ['tx'] },
  { metric: 'tilt_cd', head: 'T', sub: 'cd', cols: ['ty'] },
  { metric: 'scale', head: 'S', sub: '', cols: ['s'] },
  { metric: 'twist', head: 'W', sub: '', cols: ['theta'] },
  { metric: 'zigzag', head: 'Z', sub: '', cols: ['tx', 'ty'] },
  { metric: 'jitter', head: 'J', sub: '', cols: ['tx', 'ty'] },
];
/** The practical floors of thresholds.json `trend` (defaults): a line's weight is relative to them (display only). */
const FLOOR: Record<string, number> = { tilt_md: 0.5, tilt_cd: 0.5, scale: 0.5, twist: 0.5, zigzag: 0.3, jitter: 0.3 };
/** The rail's width: compact (a letter per lane) or 넓게 보기 (a name per lane). */
export function railWidth(wide: boolean) { return wide ? 240 : 84; }
export const TREND_UP = '#C2410C', TREND_DOWN = '#1F5FBF', TREND_FLAT = '#9AA3AF';
/** An index card (B9 storyIndex) → the lanes it is read from. */
export const CARD_LANES: Record<string, string[]> = { tilt: ['tilt_md', 'tilt_cd'], scale: ['scale'], twist: ['twist'], zigzag: ['zigzag'] };

export interface SegStyle { color: string; width: number; dash: string | null; opacity: number; caps: boolean; hidden?: boolean }

/** T2: flat grey 1.5 px; up red / down blue 2.5 + 3 × min(1, |slope| ÷ (floor × 4)); jitter up grey dashed 5 px;
 *  weak trends faint when asked, else a thin grey line (hidden: the lane goes on without a gap). null = not drawn. */
const HIDDEN: SegStyle = { color: TREND_FLAT, width: 1, dash: null, opacity: 0.7, caps: false, hidden: true };
export function segStyle(s: TrendSegment, weak: boolean): SegStyle | null {
  const w = 2.5 + 3 * Math.min(1, Math.abs(s.slope_um_per_100) / ((FLOOR[s.metric] ?? 0.5) * 4));
  switch (s.class) {
    case 'flat': return { color: TREND_FLAT, width: 1.5, dash: null, opacity: 1, caps: false };
    case 'up': return { color: TREND_UP, width: w, dash: null, opacity: 1, caps: true };
    case 'down': return { color: TREND_DOWN, width: w, dash: null, opacity: 1, caps: true };
    case 'jitter_up': return { color: TREND_FLAT, width: 5, dash: '3 2', opacity: 1, caps: true };
    case 'weak_up': return weak ? { color: TREND_UP, width: w, dash: null, opacity: 0.4, caps: true } : HIDDEN;
    case 'weak_down': return weak ? { color: TREND_DOWN, width: w, dash: null, opacity: 0.4, caps: true } : HIDDEN;
    default: return null;
  }
}

export const isTrend = (s: TrendSegment) => s.class !== 'flat';

/** "경사 MD (Tilt MD) · 120~260층 · +3.2 µm/100층 · 변화 +4.5 µm" */
export function segTitle(s: TrendSegment): string {
  const sg = (v: number) => `${v >= 0 ? '+' : ''}${fmt(v, 1)}`;
  return `${L(s.metric)} · ${s.k_start}~${s.k_end}층 · ${sg(s.slope_um_per_100)} µm/100층 · 변화 ${sg(s.delta_um)} µm`;
}

/** T3 choose: the layer display becomes the segment's range (the previous display kept to give back). */
export function chooseSeg(s: TrendSegment, z: number[], cur: { sectionMode: SectionMode; layerRange: [number, number]; selSeg: SelSeg | null }) {
  const idx = (k: number) => { let b = 0; for (let i = 0; i < z.length; i++) if (Math.abs(z[i] - k) < Math.abs(z[b] - k)) b = i; return b; };
  const prev = cur.selSeg?.prev ?? { sectionMode: cur.sectionMode, layerRange: cur.layerRange };
  return { selSeg: { metric: s.metric, k0: s.k_start, k1: s.k_end, prev }, explain: null, sectionMode: 'range' as SectionMode,
    layerRange: [idx(s.k_start), idx(s.k_end)] as [number, number] };
}
/** T3 let go (Esc, empty place, ✕): the display before the choice. */
export function releaseSeg(cur: SelSeg | null) {
  return cur ? { selSeg: null, sectionMode: cur.prev.sectionMode, layerRange: cur.prev.layerRange } : { selSeg: null };
}

export const sameSeg = (a: SelSeg | null, s: TrendSegment) => !!a && a.metric === s.metric && a.k0 === s.k_start && a.k1 === s.k_end;

/** T5 같은 층 범위의 다른 추세: trends of other lanes overlapping the chosen one by ≥ 50 % (of the shorter). */
export function overlapping(all: TrendSegment[], sel: { metric: string; k0: number; k1: number }): TrendSegment[] {
  return all.filter((s) => {
    if (s.metric === sel.metric || !isTrend(s)) return false;
    const ov = Math.min(s.k_end, sel.k1) - Math.max(s.k_start, sel.k0) + 1;
    return ov > 0 && ov / Math.min(s.k_end - s.k_start + 1, sel.k1 - sel.k0 + 1) >= 0.5;
  });
}

/** [ ] with Shift: the previous / next trend segment (any lane) from the chosen one or the selected layer. */
export function stepSeg(all: TrendSegment[], from: number, dir: 1 | -1): TrendSegment | null {
  const t = all.filter(isTrend).sort((a, b) => a.k_start - b.k_start || a.metric.localeCompare(b.metric));
  return (dir > 0 ? t.find((s) => s.k_start > from) : [...t].reverse().find((s) => s.k_start < from)) ?? null;
}

/** T4 3D colour 구간: one colour per trend segment of the lane (flat grey), cycling a small palette. */
const SEG_PALETTE = ['#C2410C', '#1F5FBF', '#2E7D32', '#7A4FD0', '#B45309', '#0E7490'];
export function segmentColours(all: TrendSegment[], metric: string, z: number[]): { colour: (string | null)[]; legend: { label: string; color: string }[] } {
  const colour: (string | null)[] = z.map(() => null);
  const legend: { label: string; color: string }[] = [];
  all.filter((s) => s.metric === metric).sort((a, b) => a.k_start - b.k_start).forEach((s) => {
    const c = isTrend(s) ? SEG_PALETTE[legend.length % SEG_PALETTE.length] : TREND_FLAT;
    if (isTrend(s)) legend.push({ label: `${s.k_start}~${s.k_end}층 ${s.slope_um_per_100 >= 0 ? '▲' : '▼'}`, color: c });
    z.forEach((k, i) => { if (k >= s.k_start && k <= s.k_end) colour[i] = c; });
  });
  return { colour, legend };
}
