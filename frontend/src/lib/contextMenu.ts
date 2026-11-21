// RC6 3 오른쪽 클릭 메뉴 — the open menu's state and the item order (the host: components/ContextMenu).
import { create } from 'zustand';
import { countUse } from './interaction';
import { shellMode } from './shellMode';
import { detail } from '../shell/detailState';

export type MenuGroup = 'open' | 'range' | 'play' | 'analyse' | 'export' | 'clear' | 'select' | 'edit' | 'other';
export const GROUP_ORDER: MenuGroup[] = ['open', 'range', 'play', 'analyse', 'export', 'clear', 'select', 'edit', 'other'];
/** v0.7.0 H2 (V070_08 1.1): the new frame's one order — 대상의 일 → 보기 → 고르기 → 내보내기 → 그 밖 */
export const GROUP_ORDER_NEW: MenuGroup[] = ['open', 'analyse', 'range', 'play', 'clear', 'select', 'export', 'edit', 'other'];
export interface MenuItem { key: string; label: string; group: MenuGroup; run: () => void; shortcut?: string; off?: string | false; testid?: string }
export interface MenuSpec { x: number; y: number; head: string; items: MenuItem[]; kind: string; name: string }

interface MenuStore { menu: MenuSpec | null; set: (m: MenuSpec | null) => void }
export const useMenu = create<MenuStore>((set) => ({ menu: null, set: (menu) => set({ menu }) }));
/** Open a chart menu (any chart; one at a time). Items are sorted by group (3.2 메뉴의 순서). */
export function openMenu(m: MenuSpec): void {
  const fresh = shellMode() === 'new';
  let src = m.items;
  if (fresh) { // H2: the first thing = the double click's (상세 보기, U-43); "Bar 보기" is "Bar 분석" with its key
    src = src.map((it) => (/^Bar 보기에서 열기/.test(it.label) ? { ...it, label: it.label.replace('Bar 보기에서 열기', 'Bar 분석에서 열기'), shortcut: it.shortcut ?? 'Enter' } : it));
    if (src.some((it) => it.key === 'open') && !src.some((it) => it.key === 'detail'))
      src = [{ key: 'detail', group: 'open', label: '상세 보기', shortcut: '두 번 클릭', run: () => detail.open(), testid: 'cm-detail' }, ...src];
  }
  const order = fresh ? GROUP_ORDER_NEW : GROUP_ORDER;
  const items = [...src].sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
  countUse(`${m.name}.menu.${m.kind}`);
  useMenu.getState().set({ ...m, items });
}
export const closeMenu = (): void => useMenu.getState().set(null);
export const menuOpen = (): boolean => useMenu.getState().menu != null;
