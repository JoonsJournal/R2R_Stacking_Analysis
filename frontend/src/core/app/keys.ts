// The frame's one place for keys (review S4-14 — FrameApp split; ARCH_05 6.7): a text field keeps its keys · what a
// part already took is left · Esc goes one step (the frame's `esc`) · else the key map; Ctrl + A never selects the
// page's text (B-23). A command is found in the list when it runs (lesson 7).
import { useEffect, useRef } from 'react';
import { keyName, type CmdCtx, type Commands } from '../commands';
import { onTopCount } from '../frame';
import type { TargetRef } from '../targets';

export type Now = { cmds: Commands; ctx: () => CmdCtx; esc: () => void; /** S5-33 §3: what Enter opens on — the current one (a grid's cell) */ cur?: () => TargetRef | null };

export function useKeys() {
  const now = useRef<Now | null>(null);
  const run = (id: string, hit?: TargetRef, more?: { place?: string; hits?: TargetRef[] }) => {
    const r = now.current;
    const c = r?.cmds.get(id);
    if (!r || !c) return;
    const cx = { ...r.ctx(), hit, ...more };
    if (c.later || c.when?.(cx)) return;
    c.run(cx);
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const name = keyName(e);
      // the app's keys that work everywhere, a text field too (UI_08 Q-2 — Ctrl + K)
      const any = now.current?.cmds.forKey(name);
      if (any && name === 'Ctrl+K') { e.preventDefault(); run(any.id); return; }
      // Esc with something on top (the search's list · a menu · a panel) is the frame's even from a text field — the
      // newest on top goes first (ARCH_05 6.7 ① · UI_08 Q-14)
      if (name === 'Escape' && onTopCount() > 0) { e.preventDefault(); now.current?.esc(); return; }
      if (e.defaultPrevented || (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)))) return;
      if ((name === 'Space' || name === 'Enter') && el?.closest('button, [role=button], summary, a[href]')) return; // (S5-31: a focused button is pressed by these — never a command too)
      if (name === 'Escape') { e.preventDefault(); now.current?.esc(); return; } // one step (ARCH_05 6.7)
      const c = now.current?.cmds.forKey(name);
      if (c) { e.preventDefault(); run(c.id, name === 'Enter' ? now.current?.cur?.() ?? undefined : undefined); return; } // (Enter: on the current one — as its menu's first open line)
      if (name === 'Ctrl+A') e.preventDefault();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  return { now, run };
}
