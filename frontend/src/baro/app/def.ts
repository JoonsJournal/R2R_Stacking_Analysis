// The process's registration (review S4-4): the only thing this app gives the frame (core/app).
import type { AppDef } from '../../core/app/def';
import { baroSource, FILTERS, SORTS } from '../explorer';
import type { TargetRef } from '../../core/targets/types';
import { t } from '../../core/terms';
import { barHref } from '../../lib/format';
import { rollHref } from '../../lib/pick';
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

/** A node's whole name (UI_07 E-61): a roll "R… · EQ · model", a bar "Bar n · R…", else its name. */
function who(tree: BaroTree, r: TargetRef): string {
  const i = tree.describe(r);
  if (r.kind === 'roll') { const [eq, product] = r.id.split('|'); return `${i.label} · ${eq} · ${product}`; }
  if (r.kind === 'bar') { const roll = (tree.path(r) ?? []).find((x) => x.kind === 'roll'); return roll ? `${i.label} · ${tree.describe(roll).label}` : i.label; }
  return i.label;
}

/** The detail pane's target tab (UI_08 D-22 · D-23 · Q3): a roll's summary · a bar's layers and grade · for several,
 *  the sum and each. Results (conclusions · numbers) come from a window — not here. */
function detailRows(tree: BaroTree, refs: TargetRef[]): [string, string][] {
  const d = (r: TargetRef) => tree.describe(r);
  if (refs.length === 1) {
    const r = refs[0], i = d(r), [eq, product] = r.id.split('|');
    // a roll's whole name is its code and its time — two lines read better than one cut (review S4-15)
    const [code, when] = (i.full ?? i.label).split('@');
    if (r.kind === 'roll') return [[t('baro.d.eq'), eq], [t('baro.d.product'), product], [t('baro.d.roll'), code], ...(when ? [[t('baro.d.rollTime'), when.replace('T', ' ')] as [string, string]] : []),
      [t('baro.d.bars'), String(i.count ?? '–')], [t('baro.d.grade'), i.mark ?? '–'], [t('baro.d.start'), i.start?.replace('T', ' ') ?? '–']];
    if (r.kind === 'bar') return [[t('baro.d.roll'), who(tree, r).split(' · ')[1] ?? '–'], [t('baro.d.layers'), String(i.count ?? '–')],
      [t('baro.d.barGrade'), i.mark ?? '–'], [t('baro.d.uid'), i.full ?? r.id]];
    return [[t(r.kind === 'eq' ? 'baro.d.eq' : 'baro.d.product'), i.label], [t('baro.d.rolls'), String(i.count ?? '–')]];
  }
  const rows: [string, string][] = [];
  if (refs.every((r) => r.kind === 'roll')) rows.push([t('baro.d.sum'), t('baro.sum.rolls', { n: refs.length, bars: refs.reduce((n, r) => n + (d(r).count ?? 0), 0) })]);
  else rows.push([t('baro.d.sum'), t('core.explorer.picked', { n: refs.length })]);
  for (const r of refs.slice(0, 20)) rows.push([d(r).label, `${d(r).count ?? '–'} · ${d(r).mark ?? '–'}`]);
  if (refs.length > 20) rows.push(['', t('core.detail.more', { n: refs.length - 20 })]);
  return rows;
}

/** The result tab until a window gives results (UI_08 Q4): rolls → the diagnosis in the frame that has it · bars →
 *  the Bar analysis there (ARCH_요약 #8 — the address mark switches this browser's frame, as [DB 연결] does). */
function resultSay(tree: BaroTree, refs: TargetRef[]) {
  const rolls = refs.filter((r) => r.kind === 'roll');
  if (rolls.length) {
    const items = rolls.map((r) => { const [equip, product] = r.id.split('|'); return { equip, product, roll: tree.describe(r).full ?? r.id.split('|')[2] }; });
    const href = rollHref(items);
    return { term: 'baro.result.diag', action: href ? { term: 'baro.result.diagGo', run: () => window.location.assign(`${href}${href.includes('?') ? '&' : '?'}shell=new`) } : undefined };
  }
  const bar = refs.find((r) => r.kind === 'bar');
  if (bar) return { term: 'baro.result.bar', action: { term: 'baro.result.barGo', run: () => window.location.assign(`${barHref(tree.describe(bar).full ?? bar.id)}?shell=new`) } };
  return null;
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
    who: (r: TargetRef) => who(tree, r),
    detailKinds: ['roll', 'bar'],
    detailRows: (refs: TargetRef[]) => detailRows(tree, refs),
    resultSay: (refs: TargetRef[]) => resultSay(tree, refs),
    // menu lines of this process (UI_07 E-69 · E-70): kept in place, off with the reason (U-46 · U-45)
    commands: [
      { id: 'baro.hide', term: 'baro.menu.hide', scope: 'app', later: 'baro.off.u46', targets: ['roll', 'bar'], run: () => {}, place: { menu: 'edit' } },
      { id: 'baro.delete', term: 'baro.menu.delete', scope: 'app', when: () => 'baro.off.u45', targets: ['roll', 'bar'], run: () => {}, place: { menu: 'edit' } },
    ],
    // E-18: no data received — both ways go to ① 데이터, in the frame that has it until it moves (ARCH_요약 #8)
    emptyRoots: { term: 'baro.empty', actions: [
      { term: 'baro.empty.db', run: () => window.location.assign('/data?shell=new') },
      { term: 'baro.empty.file', run: () => window.location.assign('/data?shell=new') },
    ] },
  };
}
