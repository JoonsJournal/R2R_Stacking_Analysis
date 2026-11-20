// RC7 3-4: the right-click menus of the 2D charts on the common bar axis (롤 경향 · Datum 추세 · 층 히트맵 · 품질 사슬) in one
// place — the start of v0.7.0's command list. In a span: the span's menu; a selection and a click outside it: let go (the
// chart does that, no menu); nothing chosen: the menu of the bar there. An item without meaning on that chart is shown
// greyed with the reason (never hidden). The run chart (RollFpRun) keeps its own richer menu (RC6 3).
import type { MenuItem, MenuSpec } from './contextMenu';
import { Lko } from './labels';

export interface BarSpanMenu {
  first: string; last: string; n: number; // the span's first · last bar label, how many bars
  open: () => void; zoom: () => void; clear: () => void;
  only?: () => void; drop?: () => void; anim?: () => void; cause?: () => void; // (a chart without them: greyed)
}
export interface BarPointMenu {
  label: string; // the bar under the mouse
  open: () => void; fit?: () => void; full: () => void; // (fit absent: greyed — the chart's value axes are fixed)
  layers?: string | false; // why 층 전체 · 홀수 · 짝수 does not apply here (false: it applies — the chart gives its own item)
}

const NO_ANALYSE = '이 차트에서는 분석 조건을 바꾸지 않음 — 롤 경향 탭에서';

export function barSpanMenu(c: BarSpanMenu, x: number, y: number, name: string): MenuSpec {
  const items: MenuItem[] = [
    { key: 'open', group: 'open', label: c.n > 1 ? `Bar 보기에서 열기 (${c.first}부터)` : 'Bar 보기에서 열기', run: c.open, testid: 'cm-open' },
    { key: 'zoom', group: 'range', label: '이 구간 확대', run: c.zoom, testid: 'cm-zoom' },
    { key: 'anim', group: 'play', label: '애니메이션 보기 (이 구간)', run: c.anim ?? (() => {}), off: c.anim ? false : '이 차트에서는 열지 않음', testid: 'cm-anim' },
    { key: 'only', group: 'analyse', label: Lko('menu_rt_only'), run: c.only ?? (() => {}), off: c.only ? false : NO_ANALYSE, testid: 'cm-only' },
    { key: 'drop', group: 'analyse', label: Lko('menu_rt_drop'), run: c.drop ?? (() => {}), off: c.drop ? false : NO_ANALYSE, testid: 'cm-drop' },
    { key: 'cause', group: 'analyse', label: '이 구간의 원인 분석', run: c.cause ?? (() => {}), off: c.cause ? false : NO_ANALYSE, testid: 'cm-cause' },
    { key: 'clear', group: 'clear', label: Lko('menu_clear'), shortcut: 'Esc', run: c.clear, testid: 'cm-clear' },
  ];
  return { x, y, head: c.n === 1 || c.first === c.last ? c.first : `${c.first} ~ ${c.last} (${c.n}개)`, items, kind: 'span', name }; // (RC8 F · I4: one bar is its name)
}

export function barPointMenu(c: BarPointMenu, x: number, y: number, name: string): MenuSpec {
  const items: MenuItem[] = [
    { key: 'open', group: 'open', label: 'Bar 보기에서 열기', run: c.open, testid: 'cm-open' },
    { key: 'fit', group: 'range', label: '값 맞춤', run: c.fit ?? (() => {}), off: c.fit ? false : '이 차트의 값 축은 고정(등급 · 소모 %p · 지수 칸)', testid: 'cm-fit' },
    { key: 'full', group: 'range', label: '전체 보기', shortcut: 'Home', run: c.full, testid: 'cm-full' },
    ...(c.layers === false ? [] : [{ key: 'layers', group: 'range' as const, label: '층 전체 · 홀수 · 짝수', run: () => {}, off: c.layers ?? '이 차트는 bar 마다 하나의 값 — 층이 없음', testid: 'cm-layers' }]),
  ];
  return { x, y, head: c.label, items, kind: 'point', name };
}
