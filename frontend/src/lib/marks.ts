// K6 공통 표시 층 (PLAN common 2.7): the marks every layer axis shows — grade changes, events (kink · step · spike),
// decisive layers, trend segments, the selected layer — as one list with one set of symbols and colours, built once
// from a bar's results (K1) and drawn by components/MarkLayer on any axis (event rail, FP chart window, …).
import type { BarDetail, BarSegments, DecisiveLayer } from '../api';
import { fmt } from './format';
import { gradeColor } from './grade';
import { L } from './labels';

export type MarkKind = 'grade' | 'kink' | 'step' | 'spike' | 'decisive' | 'segment';
export interface Mark {
  kind: MarkKind; layer: number; to?: number; // `to`: a range (segment)
  color: string; testid: string; title: string; data?: Record<string, string | number>;
}

/** One look for each kind (symbol drawn by MarkLayer; colour here). */
export const MARK_STYLE: Record<MarkKind, { color: string; symbol: '▶' | '●' | '■' | '·' | '◆' | '|' }> = {
  grade: { color: '#C2410C', symbol: '▶' }, // the colour of the grade it changes to (per mark)
  kink: { color: '#1C1F24', symbol: '●' },
  step: { color: '#1C1F24', symbol: '■' },
  spike: { color: '#9AA3AF', symbol: '·' },
  decisive: { color: '#7A4FD0', symbol: '◆' },
  segment: { color: '#D9480F', symbol: '|' },
};

export const PATTERN_KO: Record<string, string> = { translation: '전체 이동', scale: '간격', rotation: '회전', shear: '전단', single_cam: '한 카메라', mixed: '섞임' };
const DECISIVE_KO: Record<string, string> = { overlap: '교집합 변', margin: 'MARGIN 갱신', tilt: '경사 영향 상위', bow: '휨 영향 상위' };

/** The layers where the layer grade gets worse (DB grade, else ours). */
export function gradeMarks(detail: BarDetail): Mark[] {
  const z = detail.layers.layer_idx, n = z.length;
  const g = detail.layers.grade, mg = detail.margin?.grade_calc;
  const out: Mark[] = [];
  for (let i = 1; i < n; i++) {
    const a = g?.[i] ?? mg?.[i] ?? null, b = g?.[i - 1] ?? mg?.[i - 1] ?? null;
    if (a == null || b == null || !(Number(a) > Number(b))) continue;
    const to = 'ABCDE'[Number(a) - 1] ?? '?';
    out.push({ kind: 'grade', layer: z[i], color: gradeColor(to as 'A'), testid: 'rail-drop', title: `${z[i]}층 → ${to}`, data: { layer: z[i] } });
  }
  return out;
}

export function eventMarks(segs: BarSegments | null | undefined): Mark[] {
  return (segs?.events ?? []).map((e) => {
    const kind = e.kind as 'kink' | 'step' | 'spike';
    const name = kind === 'step' ? L('step') : kind === 'kink' ? L('kink') : L('spike');
    const title = `${e.layer}층 ${name} · ${L(e.signal)} ${fmt(e.size, 2)}${kind === 'kink' ? ' µm/100층' : ' µm'}`
      + ` · ${PATTERN_KO[e.pattern] ?? e.pattern}${e.pattern_cam ? ` (${e.pattern_cam})` : ''}`;
    return { kind, layer: e.layer, color: MARK_STYLE[kind].color, testid: 'rail-event', title, data: { kind, layer: e.layer, signal: e.signal } };
  });
}

/** One ◆ per layer (its kinds in the title). */
export function decisiveMarks(dec: DecisiveLayer[] | null | undefined): Mark[] {
  const by = new Map<number, DecisiveLayer[]>();
  (dec ?? []).forEach((d) => by.set(d.layer, [...(by.get(d.layer) ?? []), d]));
  return [...by.entries()].map(([layer, ds]) => ({
    kind: 'decisive' as const, layer, color: MARK_STYLE.decisive.color, testid: 'rail-decisive', data: { layer },
    title: `${ds.map((d) => `${DECISIVE_KO[d.kind] ?? d.kind}${d.side ? ` ${d.side}` : ''} 층 ${layer}${d.drop_pp ? ` −${fmt(d.drop_pp, 1)} %p` : ''}`).join(' · ')} — 결정 층 ◆`,
  }));
}

/** The layers to step through with [ ] and to tick on the slider: events (not spikes) and decisive layers. */
export function stopLayers(marks: Mark[]): number[] {
  return [...new Set(marks.filter((m) => m.kind === 'kink' || m.kind === 'step' || m.kind === 'decisive').map((m) => m.layer))].sort((a, b) => a - b);
}
