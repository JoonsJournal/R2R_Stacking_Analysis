// Screen state kept while moving between screens (PLAN common 1장, S1 · S2 · S3).
//   screen settings — each screen's last address (its settings live in the URL) in this browser tab
//                     (sessionStorage), plus what is not in the URL (scroll, zoom, tab options: useSessionState)
//   target          — what the viewer looks at now (dataset · equipment · model · roll · bar), shared by the
//                     screens: ③ / ② follow the bar seen on ④ (setting 'follow', on by default)
// The URL stays the source when it has a value (shared links, back / forward); a screen opened from the menu or a
// link takes its last state; [처음 상태로] forgets it.
import { useCallback, useState } from 'react';

export type Screen = 'timeline' | 'roll' | 'bar';
export interface Target { dataset: string; equip: string; product: string | null; roll: string | null; uid: string | null; label?: string | null }

const ss = (): Storage | null => { try { return window.sessionStorage; } catch { return null; } };
const k = (ds: string | null, s: string) => `r2r.vs.${ds ?? '-'}.${s}`;

export function saveScreen(screen: Screen, ds: string | null, pathAndSearch: string): void {
  try { ss()?.setItem(k(ds, screen), pathAndSearch); } catch { /* full or blocked: the menu opens the default */ }
}
export function screenUrl(screen: Screen, ds: string | null): string | null {
  try { return ss()?.getItem(k(ds, screen)) ?? null; } catch { return null; }
}
export function forgetScreen(screen: Screen, ds: string | null): void {
  try {
    const s = ss();
    if (!s) return;
    s.removeItem(k(ds, screen));
    for (let i = s.length - 1; i >= 0; i--) {
      const key = s.key(i);
      if (key?.startsWith(`r2r.vs.${screen}.`)) s.removeItem(key);
    }
  } catch { /* nothing kept */ }
}

/** A screen-internal setting outside the URL (tab options, zoom …), kept in this browser tab per screen. */
export function useSessionState<T>(screen: Screen, key: string, initial: T): [T, (v: T) => void] {
  const full = `r2r.vs.${screen}.${key}`;
  const [v, setV] = useState<T>(() => {
    try { const raw = ss()?.getItem(full); return raw == null ? initial : (JSON.parse(raw) as T); } catch { return initial; }
  });
  const set = useCallback((x: T) => {
    setV(x);
    try { ss()?.setItem(full, JSON.stringify(x)); } catch { /* not kept */ }
  }, [full]);
  return [v, set];
}

export function saveScroll(screen: Screen, ds: string | null, pos: Record<string, number>): void {
  try { ss()?.setItem(`${k(ds, screen)}.scroll`, JSON.stringify(pos)); } catch { /* not kept */ }
}
export function loadScroll(screen: Screen, ds: string | null): Record<string, number> | null {
  try { const raw = ss()?.getItem(`${k(ds, screen)}.scroll`); return raw ? JSON.parse(raw) as Record<string, number> : null; } catch { return null; }
}

// ---------------------------------------------------------------- following the target (S3)
const FOLLOW = 'r2r.follow';
export function followOn(): boolean {
  try { return localStorage.getItem(FOLLOW) !== '0'; } catch { return true; }
}
export function setFollow(on: boolean): void {
  try { localStorage.setItem(FOLLOW, on ? '1' : '0'); } catch { /* default on */ }
}

const TARGET = 'r2r.vs.target';
export function saveTarget(t: Target): void {
  try { ss()?.setItem(TARGET, JSON.stringify(t)); } catch { /* not kept */ }
}
export function loadTarget(ds: string | null): Target | null {
  try {
    const t = JSON.parse(ss()?.getItem(TARGET) ?? 'null') as Target | null;
    return t && t.dataset === ds ? t : null;
  } catch { return null; }
}

/** The notice shown on the screen the viewer comes back to when it followed the target to another equipment. */
export interface FollowNotice { to: string; from: string; back: string }
const NOTICE = 'r2r.vs.notice';
export function setNotice(n: FollowNotice | null): void {
  try { if (n) ss()?.setItem(NOTICE, JSON.stringify(n)); else ss()?.removeItem(NOTICE); } catch { /* none */ }
}
/** The pending notice (read; cleared by clearNotice once shown — a double first render must see it twice). */
export function takeNotice(): FollowNotice | null {
  try { const raw = ss()?.getItem(NOTICE); return raw ? JSON.parse(raw) as FollowNotice : null; } catch { return null; }
}
export function clearNotice(): void {
  try { ss()?.removeItem(NOTICE); } catch { /* none */ }
}

/** ③'s address to go back to: its last state, following the target when it is another bar / roll / equipment.
 *  Returns the address and, when the equipment · model changed, the notice to show there. */
export function rollWithTarget(saved: string | null, t: Target | null, follow = followOn()): { to: string | null; notice: FollowNotice | null } {
  if (!t || !follow) return { to: saved, notice: null };
  const base = saved ?? `/roll/${encodeURIComponent(t.equip)}`;
  const [path, query = ''] = base.split('?', 2);
  const q = new URLSearchParams(query);
  const savedEq = decodeURIComponent(path.replace(/^\/roll\/?/, '')) || null;
  const savedProduct = q.get('product');
  const sameEq = savedEq === t.equip && (t.product == null || savedProduct == null || savedProduct === t.product);
  if (!sameEq) {
    ['only', 'pick', 'from', 'to', 'rolls', 'sel'].forEach((x) => q.delete(x));
    if (t.product) q.set('product', t.product);
    if (t.roll) q.set('rolls', t.roll);
    if (t.uid) q.set('sel', t.uid);
    const to = `/roll/${encodeURIComponent(t.equip)}?${q.toString()}`;
    return { to, notice: saved && savedEq ? { to: `${t.equip}${t.roll ? ` · ${t.roll.split('@')[0]}` : ''}${t.label ? ` · ${t.label}` : ''}`, from: savedEq, back: saved } : null };
  }
  const rolls = (q.get('rolls') ?? '').split(',').filter(Boolean);
  if (t.roll && !rolls.includes(t.roll)) q.set('rolls', t.roll); // another roll of the same equipment
  const only = (q.get('only') ?? '').split(',').filter(Boolean);
  if (t.roll && only.length && !only.includes(t.roll)) q.set('only', [...only, t.roll].join(','));
  if (t.uid) q.set('sel', t.uid);
  return { to: `${path}?${q.toString()}`, notice: null };
}

/** ④'s address to go back to: its last settings, on the target bar when following. */
export function barWithTarget(saved: string | null, t: Target | null, follow = followOn()): string | null {
  if (!t?.uid || !follow) return saved;
  const query = (saved ?? '').split('?', 2)[1] ?? '';
  const q = new URLSearchParams(query);
  const savedUid = saved?.startsWith('/bar/u/') ? decodeURIComponent(saved.slice(7).split('?')[0]) : null;
  if (savedUid === t.uid) return saved;
  q.delete('layer');
  const s = q.toString();
  return `/bar/u/${encodeURIComponent(t.uid)}${s ? `?${s}` : ''}`;
}

// ---------------------------------------------------------------- the set looked at (RC8 묶음 A, U-8)
/** What every screen reads and writes (lib/link `lookedAt`): equipment · model · the chosen rolls · bar · layer. */
export interface Look { eq: string; product: string | null; rolls: string[]; uid: string | null; layer: number | null; value?: string | null }
const sameEqOf = (uid: string | null, l: Look) => !!uid && uid.split('|')[0] === l.eq && (l.product == null || uid.split('|')[1] === l.product);

/** ③'s address for the menu and the links: its last settings (tab, metric …) on the looked-at equipment · model, rolls
 *  and bar — the set chosen anywhere (⑤ too), not ③'s own last rolls. */
export function rollWithLook(saved: string | null, l: Look | null): { to: string | null; notice: FollowNotice | null } {
  if (!l) return { to: saved, notice: null };
  const [path, query = ''] = (saved ?? '').split('?', 2);
  const savedEq = decodeURIComponent(path.replace(/^\/roll\/?/, '')) || null;
  const q = new URLSearchParams(query);
  const sameEq = savedEq === l.eq && (l.product == null || q.get('product') == null || q.get('product') === l.product);
  if (!sameEq) ['only', 'pick', 'from', 'to', 'rolls', 'sel', 'product'].forEach((x) => q.delete(x));
  if (l.product) q.set('product', l.product);
  if (l.rolls.length) {
    q.set('rolls', l.rolls.join(','));
    const only = (q.get('only') ?? '').split(',').filter(Boolean);
    if (only.length && !l.rolls.every((r) => only.includes(r))) q.delete('only');
  }
  if (l.uid && sameEqOf(l.uid, l)) q.set('sel', l.uid); else q.delete('sel');
  const to = `/roll/${encodeURIComponent(l.eq)}${q.size ? `?${q.toString()}` : ''}`;
  return { to, notice: saved && savedEq && !sameEq ? { to: `${l.eq}${l.rolls.length ? ` · 롤 ${l.rolls.length}개` : ''}`, from: savedEq, back: saved } : null };
}

/** ④'s address: the looked-at bar and layer (its other settings kept); none chosen → its last address. */
export function barWithLook(saved: string | null, l: Look | null): string | null {
  if (!l?.uid) return saved;
  const q = new URLSearchParams((saved ?? '').split('?', 2)[1] ?? '');
  const savedUid = saved?.startsWith('/bar/u/') ? decodeURIComponent(saved.slice(7).split('?')[0]) : null;
  if (savedUid !== l.uid) { q.delete('layer'); q.delete('range'); q.delete('fp'); }
  if (l.layer != null) q.set('layer', String(l.layer));
  return `/bar/u/${encodeURIComponent(l.uid)}${q.size ? `?${q.toString()}` : ''}`;
}

/** ⑤'s address: the looked-at equipment and rolls (rc6 #23: kept in the address — reload · back · forward). */
export function causeWithLook(saved: string | null, l: Look | null): string | null {
  if (!l) return saved;
  const q = new URLSearchParams((saved ?? '').split('?', 2)[1] ?? '');
  if (q.get('eq') !== l.eq) q.delete('exclude');
  q.set('eq', l.eq);
  if (l.rolls.length) q.set('rolls', l.rolls.join(',')); else q.delete('rolls');
  return `/cause?${q.toString()}`;
}
