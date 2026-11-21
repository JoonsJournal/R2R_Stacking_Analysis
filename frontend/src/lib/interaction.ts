// RC5 2.1 · 2.7 the chart controls, one place for every chart: the zoom key (Windows · Linux Ctrl, Mac ⌘ — found from
// the computer, or fixed by the setting interaction.zoom_key), its name on the screen (tooltips, hint lines), the other
// settings (default tool, auto value fit …) and the use counts (tool buttons and shortcuts, counts only — sent every
// 30 s, POST /ops/usage, into analysis_stats.xlsx "조작 사용").
import { appSettings } from './appSettings';

// RC6 2: three tools that set what a drag does — [선택] (click = a point, drag = a span; the first) · [이동] · [확대·축소];
// [Bar 보기] is an action button now (ChartTools openBar), not a tool
export type Tool = 'select' | 'pan' | 'zoom';
export const TOOLS: Tool[] = ['select', 'pan', 'zoom']; // the order of the tool buttons
export interface Interaction {
  zoom_key: 'auto' | 'ctrl' | 'meta'; wheel_plain: 'scroll'; default_tool: Tool; dblclick: 'open_bar'; auto_value_fit: boolean;
  /** RC6 4.7: the value fit's share of the axis, its narrowest span (µm), 1–99 % instead of min–max, every row one span, ④'s zoom key = the layer axis (role) or the screen's horizontal axis */
  fit_fill: number; fit_min_span_um: number; fit_trim: boolean; equal_scale: boolean; axis_keys: 'role' | 'screen';
  /** RC6 ANIMATION 7.2: the fastest playback (layers / s), measured (5-5) */
  anim_speed_max: number;
  anim_trail_sec: number; // RC7 4-5: the animation's trail in seconds (0 … 5)
}
const DEFAULT: Interaction = { zoom_key: 'auto', wheel_plain: 'scroll', default_tool: 'select', dblclick: 'open_bar', auto_value_fit: true,
  fit_fill: 0.8, fit_min_span_um: 2, fit_trim: false, equal_scale: false, axis_keys: 'role', anim_speed_max: 480, anim_trail_sec: 2.5 };

export function interaction(): Interaction {
  let s: Partial<Interaction> | undefined;
  try { s = appSettings().interaction; } catch { s = undefined; }
  const r = { ...DEFAULT, ...(s ?? {}) };
  if (!TOOLS.includes(r.default_tool)) r.default_tool = 'select'; // an rc5 setting ('bar' was a tool then)
  return r;
}

/** This computer is a Mac (the zoom key is ⌘ there; Ctrl+click is a right click). */
export function isMac(): boolean {
  const n = typeof navigator === 'undefined' ? null : navigator as Navigator & { userAgentData?: { platform?: string } };
  const p = n?.userAgentData?.platform || n?.platform || '';
  return /mac|iphone|ipad/i.test(p);
}

export function zoomKey(): 'ctrl' | 'meta' {
  const k = interaction().zoom_key;
  return k === 'auto' ? (isMac() ? 'meta' : 'ctrl') : k;
}

/** The zoom key's name on the screen: "⌘" or "Ctrl". */
export const keyName = (): string => (zoomKey() === 'meta' ? '⌘' : 'Ctrl');

interface Mods { ctrlKey: boolean; metaKey: boolean }
/** A click or drag with the zoom key held. */
export const zoomHeld = (e: Mods): boolean => (zoomKey() === 'meta' ? e.metaKey : e.ctrlKey);
/** A wheel that zooms: the zoom key — and a ctrlKey wheel always (a trackpad pinch arrives so, 2.1). */
export const wheelZooms = (e: Mods): boolean => e.ctrlKey || zoomHeld(e);

/** The shortcut of each tool for its tooltip (2.3), in this computer's key names. */
export function toolTip(t: Tool, name: string, tip: string): string {
  const k = keyName();
  const keys: Record<Tool, string> = {
    select: '클릭 = 점 · 끌기 = 구간 · Shift+클릭 = 앞 점부터 구간',
    pan: 'Shift+끌기(방향 잠금) · Space+끌기 · 휠 버튼 끌기',
    zoom: `${k}+휠 · Shift+휠(값 축) · ${k}+끌기`,
  };
  return `${name} — ${keys[t]}\n${tip}`;
}

/** The hint line under every chart (2.4: the same words everywhere, made here). */
export function hintLine(opts: { main: 'bar' | 'layer'; threeD?: boolean } = { main: 'bar' }): string {
  const k = keyName(), unit = opts.main === 'bar' ? 'bar' : '층';
  // RC6 6: ④ (layers up) says which axis the zoom key takes — the layers (axis_keys = role) or the values across (screen)
  const zoom = opts.main === 'layer' ? (interaction().axis_keys === 'screen' ? '값(가로) 확대' : '층 확대') : '확대';
  return `휠 = 페이지 · ${k}+휠 = ${zoom} · Shift+휠 = 값 확대(그 줄) · 끌기 = 구간 선택 · Shift+끌기 = 이동 · ${k}+끌기 = 확대 · `
    + `클릭 = 선택 · 두 번 클릭 = ${opts.main === 'bar' ? 'Bar 보기에서 열기' : '층 상세'} · ← → = 층 한 칸(${k} = ${unit === 'bar' ? 'bar' : '열 층'}) · Home = 전체 범위 · Esc = 해제`;
}

// ---------------------------------------------------------------- use counts (2.7)
const pending: Record<string, number> = {};
let timer: ReturnType<typeof setTimeout> | null = null;

/** Count one use ("tool.zoom", "key.zoom+wheel", "btn.value_fit" …). */
export function countUse(key: string): void {
  pending[key] = (pending[key] ?? 0) + 1;
  if (timer == null && typeof window !== 'undefined') timer = setTimeout(flushUse, 30_000);
}

export function flushUse(): void {
  timer = null;
  const counts = { ...pending };
  if (!Object.keys(counts).length) return;
  Object.keys(pending).forEach((k) => delete pending[k]);
  try {
    void fetch('/api/ops/usage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ counts }), keepalive: true }).catch(() => {});
  } catch { /* counts are a help only */ }
}

if (typeof window !== 'undefined') window.addEventListener('pagehide', flushUse);
