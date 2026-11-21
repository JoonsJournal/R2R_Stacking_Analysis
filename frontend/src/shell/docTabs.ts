// v0.7.0 G4 (docs/v070/V070_06 2.1, plan 2.1): document tabs. A tab = one address (a screen as it was left). The address
// stays the truth: the screens, their parameters and the one selection are untouched; a tab only remembers where it was.
// Opening a screen reuses the tab of that screen (the active one first), else opens a new tab; [+] copies the active one.
import { useSyncExternalStore } from 'react';
import { stored, store } from '../lib/browserStore';
import type { Dom } from './cmdCore';

export type DocTab = { id: string; url: string };
type State = { tabs: DocTab[]; active: string | null };

const KEY = 'doc.tabs';
const MAX = 12;
const subs = new Set<() => void>();
let state: State = read();
let n = 0;

function read(): State {
  try {
    const v = JSON.parse(stored(KEY) ?? 'null') as State | null;
    if (v && Array.isArray(v.tabs)) return { tabs: v.tabs.filter((t) => t && typeof t.url === 'string' && typeof t.id === 'string').slice(0, MAX), active: v.active ?? null };
  } catch { /* none */ }
  return { tabs: [], active: null };
}
function write(s: State): void {
  state = s;
  store(KEY, JSON.stringify(s));
  subs.forEach((f) => f());
}
const newId = () => `t${Date.now().toString(36)}${(n++).toString(36)}`;

/** The screen an address belongs to. Detached windows are not tabs. */
export function screenOf(url: string): 'data' | 'equipment' | 'roll' | 'bar' | 'cause' | null {
  const p = url.split('?')[0];
  if (p.startsWith('/data')) return 'data';
  if (p.startsWith('/equipment')) return 'equipment';
  if (/^\/roll(\/|$)/.test(p)) return 'roll';
  if (/^\/bar(\/|$)/.test(p)) return 'bar';
  if (p.startsWith('/cause')) return 'cause';
  return null;
}

export const DOM_OF: Record<string, Dom> = { data: 'no', equipment: 'eq', roll: 'ro', bar: 'ba', cause: 'ca' };
const ROLL_TABS: Record<string, string> = { fprun: 'FP 연속 차트', trend: '롤 경향', datum: 'Datum 추세', layers: '층 히트맵', chain: '품질 사슬', margin: '마진·Grade', pooled: '풀링 추세' };

/** `분석 이름 · 대상` (V070_06 2.1). `rollTab`: the roll view's tab when the address has none (this browser's last one). */
export function tabTitle(url: string, rollTab: string | null = null): { name: string; target: string } {
  const [path, q = ''] = url.split('?');
  const sp = new URLSearchParams(q);
  const seg = path.split('/').filter(Boolean).map(decodeURIComponent);
  switch (screenOf(url)) {
    case 'data': return { name: '데이터', target: '받기 · 세트' };
    case 'equipment': return { name: sp.get('view') === 'compare' ? '설비 비교' : '타임라인', target: '설비 전체' };
    case 'roll': {
      const t = sp.get('tab') ?? rollTab ?? 'fprun';
      return { name: ROLL_TABS[t] ?? '롤 분석', target: seg[1] ?? '첫 설비' };
    }
    case 'bar': {
      if (seg[1] === 'u' && seg[2]) { const u = seg[2].split('|'); return { name: '3D 보기', target: `${u[0]} · ${(u[3] ?? '').replace(/^Bar/, 'Bar ')}` }; }
      return { name: '3D 보기', target: seg[1] ? `${seg[1]} · Bar ${seg[2] ?? ''}`.trim() : '첫 bar' };
    }
    case 'cause': return { name: '원인 판정', target: sp.get('eq') ?? '설비 고르기' };
    default: return { name: '화면', target: '' };
  }
}

/** B-11: ③ leaves `tab=` out for the FP run chart and then shows this browser's LAST tab — two document tabs with the same
 *  address would show the same tab. A tab keeps the roll tab it showed when its address was written. */
export function pinRollTab(url: string, last: string | null): string {
  if (screenOf(url) !== 'roll' || !/^\/roll\/[^/?]+/.test(url)) return url;
  const [path, q = ''] = url.split('?');
  const sp = new URLSearchParams(q);
  if (sp.get('tab')) return url;
  sp.set('tab', last && ROLL_TABS[last] ? last : 'fprun');
  return `${path}?${sp}`;
}

/** Where the address went: the active tab of that screen takes it, else the latest tab of that screen, else a new tab. */
export function onAddress(s: State, url: string, fresh = false): State {
  const kind = screenOf(url);
  if (!kind) return s;
  const act = s.tabs.find((t) => t.id === s.active);
  if (!fresh && act && act.url === url) return s;
  if (!fresh && act && screenOf(act.url) === kind) return { ...s, tabs: s.tabs.map((t) => (t.id === act.id ? { ...t, url } : t)) };
  const same = fresh ? undefined : [...s.tabs].reverse().find((t) => screenOf(t.url) === kind);
  if (same) return { tabs: s.tabs.map((t) => (t.id === same.id ? { ...t, url } : t)), active: same.id };
  const t = { id: newId(), url };
  const tabs = [...s.tabs, t];
  // (too many: the oldest tab that is not active goes)
  while (tabs.length > MAX) { const i = tabs.findIndex((x) => x.id !== t.id); tabs.splice(i, 1); }
  return { tabs, active: t.id };
}

export function closeTab(s: State, id: string): { state: State; go: string | null } {
  const i = s.tabs.findIndex((t) => t.id === id);
  if (i < 0 || s.tabs.length <= 1) return { state: s, go: null }; // (the last tab stays)
  const tabs = s.tabs.filter((t) => t.id !== id);
  if (s.active !== id) return { state: { ...s, tabs }, go: null };
  const next = tabs[Math.min(i, tabs.length - 1)];
  return { state: { tabs, active: next.id }, go: next.url };
}

export function moveTab(s: State, id: string, to: number): State {
  const i = s.tabs.findIndex((t) => t.id === id);
  if (i < 0) return s;
  const tabs = [...s.tabs];
  const [t] = tabs.splice(i, 1);
  tabs.splice(Math.max(0, Math.min(tabs.length, to)), 0, t);
  return { ...s, tabs };
}

// ── the store (this browser) ──
export const docTabs = {
  get: (): State => state,
  address: (url: string, fresh = false) => { const s = onAddress(state, pinRollTab(url, stored('roll.tab')), fresh); if (s !== state) write(s); },
  activate: (id: string) => { if (state.tabs.some((t) => t.id === id)) write({ ...state, active: id }); },
  close: (id: string): string | null => { const r = closeTab(state, id); if (r.state !== state) write(r.state); return r.go; },
  move: (id: string, to: number) => write(moveTab(state, id, to)),
  /** [+]: a copy of the active tab (the next address change of the same screen fills it) */
  duplicate: () => { const a = state.tabs.find((t) => t.id === state.active); if (a) write(onAddress(state, a.url, true)); },
};

export function useDocTabs(): State {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);
}

/** (tests) */
export function resetDocTabsForTest(s: State = { tabs: [], active: null }): void { state = s; }
