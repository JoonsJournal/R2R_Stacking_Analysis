// 7단계 차례 0 걸음 3-5 (S7_차례0_걸음3_걸음0 §6 · U-152): what is picked → the filter, one way and only when pressed — '거르기 ▸'
// 이 설비들로 · 이 모델로 · 이 기간으로 · 모두 풀기. A key is replaced (not added to), the others stay; what is picked stays;
// said with one step back (the frame's setFence). A line that does not fit what is pressed is not listed.
import type { CommandDef, CmdCtx } from '../core/commands/types';
import { sameRef, type TargetRef } from '../core/targets/types';
import { fenced, type BaroTree } from './tree';

const FILTER = { id: 'baro.filter', term: 'baro.cmd.filter' };
/** What a line acts on: a place's targets (a matrix region · column) · the row pressed (or the set, when it is in it). */
const subject = (c: CmdCtx): TargetRef[] => {
  const place = c.hits?.length && !(c.hits.length === 1 && sameRef(c.hits[0], c.hit)) ? c.hits : null; // (a row's menu gives the row as its one hit)
  return place ?? (c.hit && !c.members.some((m) => sameRef(m, c.hit)) ? [c.hit] : c.members);
};
const all = (c: CmdCtx, kind: string) => { const s = subject(c); return s.length > 0 && s.every((r) => r.kind === kind); };
const uniq = (l: string[]) => l.filter((x, i) => l.indexOf(x) === i);

export function filterCommands(tree: BaroTree): CommandDef[] {
  const set = (c: CmdCtx, f: NonNullable<CmdCtx['fence']>) => c.setFence?.(f);
  /** A roll's start date — a bar: its roll's (the matrix's cells are bars). */
  /** The equipment kept now: the fence's, else every one of the data set (the tree's — its first level). */
  const keptEqs = (c: CmdCtx): string[] => { const own = c.fence?.only?.eq ?? [];
    if (own.length) return own;
    const root = subject(c)[0]?.root;
    return root ? (tree.children(tree.rootRef(root), {}) ?? []).map((e) => e.id) : []; };
  /** The models kept now: the fence's, else every model under the data set's equipment (the tree's second level). */
  const keptModels = (c: CmdCtx): string[] => { const own = c.fence?.only?.model ?? [];
    if (own.length) return own;
    const root = subject(c)[0]?.root;
    const all = root ? (tree.children(tree.rootRef(root), {}) ?? []).flatMap((e) => (tree.children(e, {}) ?? []).map((p) => p.id.split('|')[1])) : [];
    return uniq(all).sort(); };
  const startOf = (r: TargetRef) => { const roll = r.kind === 'roll' ? r : tree.path(r)?.find((x) => x.kind === 'roll'); return roll ? tree.describe(roll).start?.slice(0, 10) : undefined; };
  return [
    // (7단계 차례 1 걸음 3-4: a grid's row · cell · region of equipment too — 현상 지도 · the equipment × model grid)
    { id: 'baro.filter.eq', term: 'baro.cmd.filter.eq', scope: 'app', place: { menu: 'open', search: true, at: ['row', 'cell', 'region'] }, parent: FILTER, hide: (c) => !all(c, 'eq'),
      run: (c) => set(c, { ...c.fence, only: { ...c.fence?.only, eq: uniq(subject(c).map((r) => r.id)) } }) },
    // (걸음 3-4 · S7_차례1_걸음3_걸음0 §3 '이것을 뺌': the equipment kept (all when none) without these — never all of them)
    { id: 'baro.filter.eqOut', term: 'baro.cmd.filter.eqOut', scope: 'app', place: { menu: 'open', at: ['row', 'cell', 'region'], placeOnly: true }, parent: FILTER,
      hide: (c) => !all(c, 'eq'),
      when: (c) => (keptEqs(c).filter((e) => !subject(c).some((r) => r.id === e)).length ? null : 'baro.off.nothingLeft'),
      run: (c) => { const out = new Set(subject(c).map((r) => r.id)), left = keptEqs(c).filter((e) => !out.has(e));
        if (left.length) set(c, { ...c.fence, only: { ...c.fence?.only, eq: left } }); } },
    // (a model row is 'EQ|MODEL' — its model's name; its equipment too (EP — the row is under one equipment))
    { id: 'baro.filter.model', term: 'baro.cmd.filter.model', scope: 'app', place: { menu: 'open', search: true }, parent: FILTER, hide: (c) => !all(c, 'product'),
      run: (c) => { const ids = subject(c).map((r) => r.id.split('|'));
        set(c, { ...c.fence, only: { ...c.fence?.only, model: uniq(ids.map((x) => x[1])), eq: uniq(ids.map((x) => x[0])) } }); } },
    // (7단계 차례 1 걸음 4-2 · S7-30 §3 ②: a grid's COLUMN is a model across equipment — narrow the models only; the
    //  explorer's model row (EP) keeps 'baro.filter.model', which narrows the equipment too)
    { id: 'baro.filter.modelOnly', term: 'baro.cmd.filter.modelOnly', scope: 'app', place: { menu: 'open', at: ['mcol'], placeOnly: true }, parent: FILTER, hide: (c) => !all(c, 'model'),
      run: (c) => set(c, { ...c.fence, only: { ...c.fence?.only, model: uniq(subject(c).map((r) => r.id.split('|')[1])) } }) },
    { id: 'baro.filter.modelOut', term: 'baro.cmd.filter.modelOut', scope: 'app', place: { menu: 'open', at: ['mcol'], placeOnly: true }, parent: FILTER, hide: (c) => !all(c, 'model'),
      when: (c) => (keptModels(c).filter((m) => !subject(c).some((r) => r.id.split('|')[1] === m)).length ? null : 'baro.off.nothingLeft'),
      run: (c) => { const out = new Set(subject(c).map((r) => r.id.split('|')[1])), left = keptModels(c).filter((m) => !out.has(m));
        if (left.length) set(c, { ...c.fence, only: { ...c.fence?.only, model: left } }); } },
    { id: 'baro.filter.period', term: 'baro.cmd.filter.period', scope: 'app', place: { menu: 'open', search: true, at: ['region', 'col'] }, parent: FILTER, // (the roll matrix's region · column too)
      hide: (c) => !(all(c, 'roll') || (all(c, 'bar') && !!c.hits?.length)), // (bars only as a place's targets — the matrix's cells; not a Bar window's bar) when: (c) => (subject(c).some((r) => !!startOf(r)) ? null : 'baro.off.noStart'),
      run: (c) => { const d = subject(c).map(startOf).filter((x): x is string => !!x).sort();
        if (d.length) set(c, { ...c.fence, period: [d[0], d[d.length - 1]] }); } },
    { id: 'baro.filter.clear', term: 'baro.cmd.filter.clear', scope: 'app', place: { menu: 'open', search: true, at: ['region', 'col', 'empty'] }, parent: FILTER,
      hide: (c) => !!c.inWindow || !c.fence || !fenced(c.fence), run: (c) => set(c, {}) }, // (a window's menu: its head line has the slice's ✕)
  ];
}
