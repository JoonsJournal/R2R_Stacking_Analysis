// 7단계 차례 8 걸음 4 (걸음 12 — 조작 훑기 · V070_14 §4 의 규칙 '오른쪽 클릭은 어디서나 퀵 메뉴'): the 7단계 windows whose body
// takes a right click only over its own data (or not at all) left the browser's menu elsewhere (ops_check — 12 windows). A
// right click no inner handler took (not `defaultPrevented`) gets the window's empty-place quick menu — as the roll matrix's
// empty place (📌 · its options · 창 ▸). Wrapped once here for the kinds named (no layout box — `display: contents`).
import { createElement, type ComponentType, type MouseEvent } from 'react';
import { t } from '../core/terms';
import type { BodyProps, WindowKind } from '../core/windows/kind';

export function withEmptyMenu(Body: ComponentType<BodyProps>, term: string): ComponentType<BodyProps> {
  const Wrapped = (p: BodyProps) => createElement('div', {
    style: { display: 'contents' }, 'data-empty-menu': '',
    onContextMenu: (e: MouseEvent) => { if (e.defaultPrevented) return; e.preventDefault(); p.menu({ place: 'empty', head: t(term) }, e.clientX, e.clientY); },
  }, createElement(Body, p));
  Wrapped.displayName = `EmptyMenu(${Body.displayName ?? Body.name ?? 'Body'})`;
  return Wrapped;
}

/** The kinds named get the wrapped body (the others as they are). */
export function withEmptyMenus<K extends WindowKind>(list: K[], ids: string[]): K[] {
  // (a body not yet defined — a test that loads its module first, through an import circle: left as it is)
  return list.map((k) => (ids.includes(k.id) && k.Body ? { ...k, Body: withEmptyMenu(k.Body, k.term) } : k));
}
