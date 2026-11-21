// v0.7.0 G2 (plan 2.3): a ribbon button calls the SAME command as the in-screen control. A screen offers a command while
// it is mounted — `useOffer('roll.anim', run, off)` next to its own button — and the ribbon (and later the quick menu,
// the search box, the shortcuts) calls it through here. Commands that are only an address change need no offer: the
// command list (commands.ts) does them itself.
// Several mounted things may offer the same command (two charts' tool rows): the one touched last (pointer down inside
// it — `useOfferMany`'s root) or else offered last answers. G4's "지금 쓰는 창" replaces the touch.
import { type RefObject, useEffect, useRef, useSyncExternalStore } from 'react';

export type Offer = { run: () => void; off?: string | null; on?: boolean };
type Box = { current: Offer; at: number };

const offers = new Map<string, Box[]>();
const listeners = new Set<() => void>();
let version = 0;
let clock = 0;
const bump = () => { version++; listeners.forEach((l) => l()); };

const PENDING_MS = 15_000;
let pending: { id: string; at: number } | null = null;

/** Run `id` as soon as a screen offers it (the ribbon moved to that screen first). */
export function requestRun(id: string): void {
  pending = { id, at: Date.now() };
}

export function offered(id: string): Offer | null {
  const l = offers.get(id);
  if (!l?.length) return null;
  return l.reduce((a, b) => (b.at > a.at ? b : a)).current;
}

export function useOffers(): number {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => version, () => version);
}

/** A requested command runs once its screen offers it AND can run it (a screen offers first, then reads its data:
 *  ④ before its bar arrives says "bar 를 연 뒤에" — v0.7.0 B-4). */
function tryPending(id: string, box: Box): void {
  if (pending?.id !== id) return;
  if (Date.now() - pending.at >= PENDING_MS) { pending = null; return; }
  if (box.current.off) return; // (asked again when this offer's state changes)
  pending = null;
  setTimeout(() => { if (offers.get(id)?.includes(box)) box.current.run(); }, 0);
}

function add(id: string, box: Box): () => void {
  const l = offers.get(id) ?? [];
  l.push(box);
  offers.set(id, l);
  tryPending(id, box);
  return () => {
    const m = offers.get(id);
    if (!m) return;
    const i = m.indexOf(box);
    if (i >= 0) m.splice(i, 1);
    if (!m.length) offers.delete(id);
  };
}

/** Offer a command while this component is mounted. `run` may change every render (the latest is called); `off` is the
 *  reason the command cannot run now (null = it can); `on` = shown pressed. */
export function useOffer(id: string | null, run: () => void, off: string | null = null, on?: boolean): void {
  const box = useRef<Box>({ current: { run, off, on }, at: ++clock });
  box.current.current.run = run;
  const prev = useRef<string>('');
  useEffect(() => {
    if (!id) return undefined;
    box.current.at = ++clock;
    const undo = add(id, box.current);
    bump();
    return () => { undo(); bump(); };
  }, [id]);
  useEffect(() => {
    box.current.current.off = off;
    box.current.current.on = on;
    const k = `${off}|${on}`;
    if (prev.current !== k) { prev.current = k; bump(); }
    if (id && !off) tryPending(id, box.current);
  }, [off, on, id]);
}

/** Offer a set of commands that changes with what is shown (a chart's tool row). `root`: pointer down inside it makes
 *  these the ones the ribbon calls. */
export function useOfferMany(entries: Record<string, Offer | null | undefined>, root?: RefObject<HTMLElement | null>): void {
  const boxes = useRef(new Map<string, Box>());
  const live = Object.entries(entries).filter((e): e is [string, Offer] => !!e[1]);
  for (const [id, o] of live) { const b = boxes.current.get(id); if (b) b.current = o; }
  const ids = live.map(([id]) => id).sort().join(',');
  const state = live.map(([id, o]) => `${id}:${o.off ?? ''}:${o.on ? 1 : 0}`).join('|');
  useEffect(() => {
    const kept = boxes.current;
    const undo: (() => void)[] = [];
    for (const [id, o] of live) {
      const b: Box = boxes.current.get(id) ?? { current: o, at: ++clock };
      b.current = o;
      boxes.current.set(id, b);
      undo.push(add(id, b));
    }
    bump();
    return () => { undo.forEach((u) => u()); for (const id of [...kept.keys()]) if (!ids.split(',').includes(id)) kept.delete(id); bump(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);
  useEffect(() => {
    bump();
    boxes.current.forEach((b, id) => tryPending(id, b));
  }, [state]);
  useEffect(() => {
    const el = root?.current;
    if (!el) return undefined;
    const touch = () => { const t = ++clock; boxes.current.forEach((b) => { b.at = t; }); bump(); };
    el.addEventListener('pointerdown', touch, true);
    return () => el.removeEventListener('pointerdown', touch, true);
  }, [root]);
}

/** (tests) */
export function clearOffersForTest(): void {
  offers.clear();
  bump();
}
