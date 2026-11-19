// RC6 3 오른쪽 클릭 메뉴 — the open menu's state and the item order (the host: components/ContextMenu).
import { create } from 'zustand';
import { countUse } from './interaction';

export type MenuGroup = 'open' | 'range' | 'play' | 'analyse' | 'export' | 'clear';
export const GROUP_ORDER: MenuGroup[] = ['open', 'range', 'play', 'analyse', 'export', 'clear'];
export interface MenuItem { key: string; label: string; group: MenuGroup; run: () => void; shortcut?: string; off?: string | false; testid?: string }
export interface MenuSpec { x: number; y: number; head: string; items: MenuItem[]; kind: string; name: string }

interface MenuStore { menu: MenuSpec | null; set: (m: MenuSpec | null) => void }
export const useMenu = create<MenuStore>((set) => ({ menu: null, set: (menu) => set({ menu }) }));
/** Open a chart menu (any chart; one at a time). Items are sorted by group (3.2 메뉴의 순서). */
export function openMenu(m: MenuSpec): void {
  const items = [...m.items].sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group));
  countUse(`${m.name}.menu.${m.kind}`);
  useMenu.getState().set({ ...m, items });
}
export const closeMenu = (): void => useMenu.getState().set(null);
export const menuOpen = (): boolean => useMenu.getState().menu != null;
