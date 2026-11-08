// In-app navigation that keeps the viewer's choices. Every internal link goes through here so the
// dataset (and the per-viewer view settings ref / n / ma) ride along in the URL: a reload, a copied
// link or the sidebar shows the same thing. Navigation is always client-side (router), never a
// full page load.
import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { currentDataset } from '../api';

/** URL keys carried from page to page (everything else belongs to one screen). */
export const STICKY = ['dataset', 'ref', 'n', 'ma', 'coord', 'off'] as const;

export function withSticky(to: string, search: string = window.location.search): string {
  const [path, query = ''] = to.split('?', 2);
  const next = new URLSearchParams(query);
  const cur = new URLSearchParams(search);
  for (const k of STICKY) {
    const v = cur.get(k);
    if (v != null && !next.has(k)) next.set(k, v);
  }
  const ds = currentDataset(); // chosen but maybe not yet written to the URL
  if (ds && !next.has('dataset')) next.set('dataset', ds);
  const s = next.toString();
  return s ? `${path}?${s}` : path;
}

export function useAppNav() {
  const nav = useNavigate();
  return useCallback((to: string, opts?: { replace?: boolean }) => nav(withSticky(to), opts), [nav]);
}

// last screen of ③ / ④ per dataset, so the sidebar returns to the same equipment · model · bar
const LAST = 'r2r.last';

export function rememberScreen(section: 'roll' | 'bar', dataset: string | null, pathAndSearch: string): void {
  if (!dataset) return;
  try {
    const all = JSON.parse(localStorage.getItem(LAST) ?? '{}') as Record<string, Record<string, string>>;
    all[dataset] = { ...all[dataset], [section]: pathAndSearch };
    localStorage.setItem(LAST, JSON.stringify(all));
  } catch { /* storage unavailable: the sidebar opens the first equipment */ }
}

export function lastScreen(section: 'roll' | 'bar', dataset: string | null): string | null {
  if (!dataset) return null;
  try {
    const all = JSON.parse(localStorage.getItem(LAST) ?? '{}') as Record<string, Record<string, string>>;
    return all[dataset]?.[section] ?? null;
  } catch { return null; }
}

/** Per-viewer setting: URL first, then this browser's last choice (localStorage). */
export function stored(key: string): string | null {
  try { return localStorage.getItem(`r2r.${key}`); } catch { return null; }
}

export function store(key: string, value: string | null): void {
  try {
    if (value == null) localStorage.removeItem(`r2r.${key}`); else localStorage.setItem(`r2r.${key}`, value);
  } catch { /* private window: URL only */ }
}
