// 검토 S8-8 R-1 (field 12/15 — the 3D view's double click opened no detail pane; the sweep found 30 more windows the same):
// '두 번 클릭 → 상세 창' (U-43 · U-129) wherever a window is — a double click no inner part took (it did not look at a more exact
// target itself — a bar under the pointer — nor prevent it) shows the window's own target in the detail pane. Not on a button ·
// a field · a link · a menu line. Wrapped once for every kind (no layout box — `display: contents`, as withEmptyMenu).
import { createElement, useCallback, useRef, type ComponentType, type MouseEvent } from 'react';
import type { BodyProps, WindowKind } from '../core/windows/kind';
import type { TargetRef } from '../core/targets';

const SKIP = 'button, input, select, textarea, a[href], summary, [role=menuitem], [role=tab], [data-dbl-skip]';

export function withDoubleLook(Body: ComponentType<BodyProps>): ComponentType<BodyProps> {
  const Wrapped = (p: BodyProps) => {
    const looked = useRef(0);
    const pl = useRef(p.look); pl.current = p.look;
    const look = useCallback((ref: TargetRef, tab?: Parameters<BodyProps['look']>[1]) => { looked.current = Date.now(); pl.current(ref, tab); }, []);
    return createElement('div', {
      style: { display: 'contents' }, 'data-dbl-look': '',
      onDoubleClick: (e: MouseEvent) => {
        if (e.defaultPrevented || Date.now() - looked.current < 400) return; // (the body looked itself — its target is the more exact one)
        if (e.target instanceof Element && e.target.closest(SKIP)) return;
        const ref = p.resolved.units[0]?.ref;
        if (ref) pl.current(ref);
      },
    }, createElement(Body, { ...p, look }));
  };
  Wrapped.displayName = `DoubleLook(${Body.displayName ?? Body.name ?? 'Body'})`;
  return Wrapped;
}

/** Every kind's body wrapped (a body not yet defined — a test that loads its module first: left as it is). */
export function withDoubleLooks<K extends WindowKind>(list: K[]): K[] {
  return list.map((k) => (k.Body ? { ...k, Body: withDoubleLook(k.Body as ComponentType<BodyProps>) } : k));
}
