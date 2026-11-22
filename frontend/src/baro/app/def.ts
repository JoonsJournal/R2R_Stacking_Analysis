// The process's registration (review S4-4): the only thing this app gives the frame (core/app).
import type { AppDef } from '../../core/app/def';
import { baroSource, FILTERS, SORTS } from '../explorer';
import type { TargetRef } from '../../core/targets/types';
import { t } from '../../core/terms';
import { KINDS } from '../kinds';
import { readDatasets } from '../server';
import '../terms';
import { BaroTree } from '../tree';

/** Where the chosen things are: "EQ001 · CM03" (one equipment and model) · "EQ001" · else "설비 n". */
function where(m: TargetRef[]): string {
  const eqs = new Set(m.map((r) => r.id.split('|')[0]));
  const models = new Set(m.map((r) => r.id.split('|').slice(0, 2).join(' · ')));
  if (eqs.size === 1 && models.size === 1 && m[0].kind !== 'eq') return [...models][0];
  if (eqs.size === 1) return [...eqs][0];
  return t('baro.sum.eqs', { n: eqs.size });
}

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
    explorer: (o) => baroSource({ tree, root: o.root, rootName: o.rootName, others: o.roots.map((r) => ({ id: r.id, name: r.name, n: r.n ?? 0 })),
      filter: o.filter, filters: o.filters, sort: o.sort, go: o.go }),
    explorerLabel: 'baro.explorer.label',
    filters: FILTERS,
    sorts: SORTS,
    targetName: (units: TargetRef[]) => where(units), // S4-12: "EQ001 · CM03" — the same words as the foot's right
    summary: (m: TargetRef[]) => { // UI_07 E-78: "선택 bar n" / "롤 n · bar N" · right: "설비 · 모델" or "설비 n"
      const right = where(m);
      if (m.every((r) => r.kind === 'bar')) return { left: t('baro.sum.bars', { n: m.length }), right };
      if (m.every((r) => r.kind === 'roll')) return { left: t('baro.sum.rolls', { n: m.length, bars: m.reduce((n, r) => n + (tree.describe(r).count ?? 0), 0) }), right };
      return { left: t('core.explorer.picked', { n: m.length }), right };
    },
    // E-18: no data received — both ways go to ① 데이터, in the frame that has it until it moves (ARCH_요약 #8)
    emptyRoots: { term: 'baro.empty', actions: [
      { term: 'baro.empty.db', run: () => window.location.assign('/data?shell=new') },
      { term: 'baro.empty.file', run: () => window.location.assign('/data?shell=new') },
    ] },
  };
}
