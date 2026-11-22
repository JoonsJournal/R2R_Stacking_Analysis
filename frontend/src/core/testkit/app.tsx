// The invented process's registration (review S4-4 — "the invented process comes up with core/app alone"): a store
// of shelves, boxes and items (core/testkit/process). The mock-up (mock.html, dev server only) mounts core's frame
// with this, the same way the app mounts it with its own — one mounting path. Test code and the mock-up only (L-4).
import type { AppDef, AppTree } from '../app/def';
import type { RowInfo, TreeSource } from '../frame/TreePane';
import type { TargetRef } from '../targets/types';
import { registerTerms, t } from '../terms';
import { defineKinds } from '../windows/kind';
import { makeData, makeTree, S } from './process';
import { Units } from './Units';

registerTerms({
  'test.app': '창고 살핌',
  'test.kind.store': '창고', 'test.kind.shelf': '선반', 'test.kind.box': '상자', 'test.kind.item': '물건', 'test.kind.book': '장부', 'test.kind.order': '주문',
  'test.pos.cm': '깊이(cm)', 'test.pos.in': '깊이(in)',
  'test.win.tiles': '상자 견줌', 'test.win.table': '물건 표', 'test.win.scatter': '흩어 봄',
  'test.off.need': '상자 2개 이상 선택 — 지금 1개',
  'test.one.scatter': '상자의 값을 두 축에 점으로 흩어 견줌',
  'test.unit.box': '상자 {n}', 'test.unit.item': '물건 {n}',
  'test.explorer.label': '창고의 물건',
  'test.root.st1': '창고 1',
}, 'test');

export function testApp(): AppDef {
  const data = makeData();
  const base = makeTree(data);
  const listeners = new Set<() => void>();
  const tree: AppTree = {
    ...base,
    version: 0,
    subscribe: (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; },
    rootRef: (root: string): TargetRef => ({ root, kind: 'store', id: root }),
  };
  const kinds = defineKinds([
    { id: 'tiles', term: 'test.win.tiles', icon: 'l22', takes: { unit: 'box', way: 'tiles', fit: 'down', max: 6, over: 'page' }, options: [], Body: Units, min: { w: 240, h: 160 } },
    { id: 'table', term: 'test.win.table', icon: 'xls', takes: { unit: 'shelf', way: 'pool', fit: 'both' }, options: [], Body: Units, min: { w: 240, h: 160 } },
    { id: 'scatter', term: 'test.win.scatter', icon: 'img', takes: { unit: 'box', way: 'overlay', fit: 'down', max: 4, over: 'refuse' }, options: [], Body: Units, min: { w: 240, h: 160 },
      off: 'test.off.need', one: 'test.one.scatter' },
  ]);
  const icon: Record<string, string> = { store: 'o-db', shelf: 'folder', box: 'o-ba', item: 'tag' };
  const source = (o: { filter: string }): TreeSource => {
    const kids = (r: TargetRef) => base.children(r, {}) ?? [];
    const f = o.filter.trim().toLowerCase();
    return {
      version: 0,
      subscribe: tree.subscribe,
      roots: () => [tree.rootRef(S)],
      load: () => ({ state: 'ready' }),
      children: (r) => kids(r).filter((c) => !f || c.id.toLowerCase().includes(f) || kids(c).some((x) => x.id.toLowerCase().includes(f))),
      info: (r): RowInfo => ({
        label: r.kind === 'store' ? t(`test.root.${r.id}`) : r.id, icon: icon[r.kind], pick: r.kind !== 'store',
        count: r.kind === 'item' ? undefined : t(r.kind === 'box' ? 'test.unit.item' : 'test.unit.box', { n: kids(r).length }),
      }),
      reread: () => {},
      path: (r) => { const out: TargetRef[] = []; for (let p = base.parent(r); p; p = base.parent(p)) out.unshift(p); return out; },
      leaf: (r) => r.kind === 'item',
    };
  };
  return {
    id: 'anda-test', shape: 1, title: 'test.app', kinds, tree,
    roots: async () => [{ id: S, name: t('test.root.st1'), isDefault: true }],
    explorer: (o) => source(o),
    explorerLabel: 'test.explorer.label',
  };
}
