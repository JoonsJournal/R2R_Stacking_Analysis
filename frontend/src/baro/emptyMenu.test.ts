import { describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';
import type { BodyProps, WindowKind } from '../core/windows/kind';
import { withEmptyMenu, withEmptyMenus } from './emptyMenu';
import { KINDS } from './kinds';
import { S7_KINDS } from './optionTable';
import './terms';

const Body = () => null;
describe('a right click no part took → the window\'s empty-place quick menu (차례 8 걸음 4)', () => {
  it('not taken: the menu at the point · taken (defaultPrevented): nothing more', () => {
    const menu = vi.fn();
    const el = (withEmptyMenu(Body, 'baro.kind.relation') as (p: BodyProps) => ReactElement)({ menu } as unknown as BodyProps) as ReactElement<{ onContextMenu: (e: unknown) => void }>;
    const pd = vi.fn();
    el.props.onContextMenu({ defaultPrevented: false, preventDefault: pd, clientX: 5, clientY: 7 });
    expect(pd).toHaveBeenCalled();
    expect(menu).toHaveBeenCalledWith({ place: 'empty', head: '관계 보기' }, 5, 7);
    el.props.onContextMenu({ defaultPrevented: true, preventDefault: pd, clientX: 1, clientY: 1 });
    expect(menu).toHaveBeenCalledTimes(1);
  });
  it('only the kinds named are wrapped — the 7단계 fourteen in the registry', () => {
    const ks = [{ id: 'a', term: 't', Body }, { id: 'b', term: 't', Body }] as unknown as WindowKind[];
    const out = withEmptyMenus(ks, ['b']);
    expect([out[0].Body === Body, out[1].Body === Body]).toEqual([true, false]);
    expect(KINDS.list.filter((k) => S7_KINDS.includes(k.id) && !String((k.Body as { displayName?: string }).displayName ?? '').includes('EmptyMenu(') /* (검토 S8-8 R-1: every body is then wrapped by DoubleLook(…)) */).map((k) => k.id)).toEqual([]);
  });
});
