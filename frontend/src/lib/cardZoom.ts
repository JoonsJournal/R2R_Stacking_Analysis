// U-185 (차트 조작 대조표 — '전부 빠짐 · 작음' 의 줄): the charts' one set of controls for a small fixed SVG chart — across: the zoom key
// + wheel zooms about the pointer · drag tools · Home; the values: Shift + wheel over the value axis (left `valueW` px) zooms about the
// middle · Home both back. The chart keeps drawing in its own units: `a`·`b` = the shown range across, `vz` = the values' zoom factor
// (1 = as drawn; < 1 = closer). Old frame safe (no core here).
import { useRef, useState } from 'react';
import { useChartNav } from './useChartNav';
import type { Tool } from './interaction';

export function useCardZoom({ full, plotX, plotW, valueW = 40, name, minSpan }: { full: [number, number]; plotX: number; plotW: number; valueW?: number; name: string; minSpan?: number }) {
  const [range, setRange] = useState<[number, number] | null>(null), [vz, setVz] = useState(1), [tool, setTool] = useState<Tool>('select');
  const box = useRef<HTMLElement | null>(null);
  const [a, b] = range ?? full;
  const unitAt = (cx: number) => { const r = box.current?.getBoundingClientRect(); return r ? a + ((cx - r.left - plotX) / Math.max(1e-9, plotW)) * (b - a) : a; };
  const { ref } = useChartNav({ axis: 'x', full, range: [a, b], minSpan: minSpan ?? Math.max(1e-6, (full[1] - full[0]) / 50), name, tool, setTool, unitAt: (cx) => unitAt(cx),
    setRange: (r) => setRange(r ? [Math.max(full[0], r[0]), Math.min(full[1], r[1])] : null), onHomeAll: () => { setRange(null); setVz(1); },
    valueZone: (_t, cx) => { const r = box.current?.getBoundingClientRect(); return !!r && cx - r.left < valueW; }, onValueZoom: (f) => setVz((v) => Math.max(0.05, Math.min(20, v * f))) });
  /** the value range [lo, hi] zoomed about its middle */
  const zoomV = (lo: number, hi: number): [number, number] => { const m = (lo + hi) / 2, h = ((hi - lo) / 2) * vz; return [m - h, m + h]; };
  const zoomed = vz !== 1 || a !== full[0] || b !== full[1];
  return { ref: (el: HTMLElement | null) => { box.current = el; ref(el); }, a, b, vz, zoomV, zoomed, rangeAttr: `${+a.toFixed(3)}-${+b.toFixed(3)}` };
}

/** 검토 S7-119: while zoomed, the points the zoom leaves out are said in the chart's corner — '범위 밖 n 개' (and 'NG m' where the
 *  chart knows the grade); nothing when none or not zoomed. */
export function outNote(zoomed: boolean, n: number, ng?: number): string | null {
  if (!zoomed || n <= 0) return null;
  return `범위 밖 ${n} 개${ng != null ? ` (NG ${ng})` : ''}`;
}
