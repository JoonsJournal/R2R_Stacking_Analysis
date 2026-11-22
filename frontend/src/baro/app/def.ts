// The process's registration (review S4-4): the only thing this app gives the frame (core/app).
import type { AppDef } from '../../core/app/def';
import { baroSource } from '../explorer';
import { KINDS } from '../kinds';
import { readDatasets } from '../server';
import '../terms';
import { BaroTree } from '../tree';

export function baroApp(): AppDef {
  const tree = new BaroTree();
  return {
    id: 'baro',
    shape: 1,
    title: 'baro.app',
    build: { name: String(import.meta.env.VITE_BUILD_NAME ?? 'dev'), made: Number(import.meta.env.VITE_BUILD_MADE ?? 0), shape: 1 },
    kinds: KINDS,
    tree,
    roots: async () => (await readDatasets()).map((d) => ({ id: d.id, name: d.name, n: d.n_bars, isDefault: d.default })),
    explorer: (o) => baroSource({ tree, root: o.root, rootName: o.rootName, others: o.roots.map((r) => ({ id: r.id, name: r.name, n: r.n ?? 0 })), filter: o.filter, go: o.go }),
    explorerLabel: 'baro.explorer.label',
  };
}
