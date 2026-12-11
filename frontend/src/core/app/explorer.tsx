// The explorer's view around the registered tree (review S4-14 — FrameApp split; UI_07): head buttons · panel · chips ·
// foot with the run button · width grip · tree · no data. Its memory and source are explorerState.ts.
import type { useExplorer } from './explorerState';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Chips, Explorer, ExplorerFoot, ExplorerTools, FilterPanel, TreePane, WidthGrip, type Chip } from '../frame';
import type { TargetRef } from '../targets';
import { keyOf } from '../targets/types';
import { t } from '../terms';
import type { AppDef } from './def';
import type { RootsState } from './roots';
import type { Selection } from './selection';

export function ExplorerArea(p: {
  def: AppDef; S: Selection; roots: RootsState; E: ReturnType<typeof useExplorer>;
  run: { text: string; off?: string; go: () => void };
  onEnter: () => void; onDouble: (r: TargetRef) => void; onMenu: (r: TargetRef, x: number, y: number, opener: HTMLElement | null) => void;
  /** rc5 #2: a pick here lets the frame's '지금 묶음' go (the explorer's pick is what the windows follow again). */
  unlead?: () => void;
  /** rc5 #2: the frame's '지금 묶음' — its rows (and those above it) marked. */
  lead?: TargetRef | null;
}): ReactNode {
  const { def, S, roots } = p;
  const { state: X, view: v } = p.E;
  const filtered = Object.values(v.filters).some(Boolean);
  const [, treeTick] = useState(0); // (the foot's counts read the tree — drawn again when its answers come, not only on the frame's next render)
  useEffect(() => { let f = 0; const off = def.tree.subscribe(() => { if (!f) f = requestAnimationFrame(() => { f = 0; treeTick((n) => n + 1); }); }); return () => { off(); if (f) cancelAnimationFrame(f); }; }, [def.tree]);
  const unfilter = () => { v.setFilter(''); v.put({ filters: {}, sort: v.sorts[0]?.id }); };
  const chips: Chip[] = [
    ...(def.filters ?? []).filter((f) => v.filters[f.id]).map((f) => ({ id: f.id, text: `${t(f.term)} ${t(f.options.find((o) => o.id === v.filters[f.id])?.term ?? '')}`,
      clear: () => v.put({ filters: { ...v.filters, [f.id]: '' } }) })),
    ...(v.sorts.length > 1 && v.sort !== v.sorts[0].id ? [{ id: 'sort', text: t((() => { const x = v.sorts.find((y) => y.id === v.sort); return x?.chip ?? x?.term ?? ''; })()), clear: () => v.put({ sort: v.sorts[0].id }) }] : []),
  ];
  const summary = S.members.length ? def.summary?.(S.members) ?? { left: t('core.explorer.picked', { n: S.members.length }) } : { left: t('core.explorer.nothing') };
  const head = roots === null ? <span className="t-label">{t('core.roots.loading')}</span>
    : 'err' in roots ? <span className="t-label">{t('core.roots.failed', { why: roots.err })}</span> : null;
  const root = S.root;
  const leadChain = useMemo(() => { const out: TargetRef[] = []; let r: TargetRef | null | undefined = p.lead; for (let i = 0; r && i < 16; i++) { out.push(r); r = def.tree.parent(r); } return out; }, [p.lead ? keyOf(p.lead) : '', def.tree]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Explorer rows={[]} onRow={() => {}} onToggle={() => {}} head={head} filter={v.filter} onFilter={v.setFilter} filterRef={X.filterRef}
      tools={<ExplorerTools filtered={filtered} panel={v.panel} togglePanel={() => v.setPanel(!v.panel)} sortOn={v.sort !== (v.sorts[0]?.id ?? '')}
        sortText={t(v.sorts.find((x) => x.id === v.sort)?.term ?? 'core.explorer.sortNone')}
        toggleSort={() => { if (v.sorts.length > 1) v.put({ sort: v.sorts[(v.sorts.findIndex((x) => x.id === v.sort) + 1) % v.sorts.length].id }); }}
        collapse={() => { if (root) v.put({ open: { ...v.ex.open, [root]: [keyOf(def.tree.rootRef(root))] } }); }}
        close={() => v.put({ shown: false })} />}
      under={<>
        {def.Slice && root && <def.Slice root={root} fence={S.fence} setFence={S.setFence} where="explorer" pickRoot={() => { p.unlead?.(); S.pickAll([def.tree.rootRef(root)]); }} />}
        {v.panel && <FilterPanel close={() => v.setPanel(false)} groups={(def.filters ?? []).map((f) => ({ id: f.id, name: t(f.term), value: v.filters[f.id] ?? '',
          options: f.options.map((o) => ({ id: o.id, text: t(o.term) })), set: (x: string) => v.put({ filters: { ...v.filters, [f.id]: x } }) }))} />}
        <Chips chips={chips} />
      </>}
      foot={<ExplorerFoot left={summary.left} right={summary.right} clear={S.members.length ? () => { p.unlead?.(); S.unpick(); } : undefined} /* (대조표 X3: ✕ lets the lead go too — as a tree click) */ run={p.run} />}
      extra={<WidthGrip width={X.width ?? (window.innerWidth < 1400 ? 220 : 260)} min={220} max={420} set={(w) => v.put({ width: w })} />}>
      {X.source && <TreePane source={X.source} open={X.openNodes} setOpen={X.setOpen} members={S.members} cur={S.set?.cur ?? null} pick={(r, m) => { p.unlead?.(); S.pick(r, { ...m, from: 'explorer' }); }} lead={leadChain} pickAll={S.pickAll}
        onEnter={p.onEnter} onDouble={p.onDouble} label={def.explorerLabel ? t(def.explorerLabel) : undefined} onMenu={p.onMenu}
        none={v.filter || filtered ? { text: t('core.explorer.none'), action: { text: t('core.explorer.unfilter'), run: unfilter } } : undefined} />}
      {!X.source && roots && 'list' in roots && !roots.list.length && def.emptyRoots && (
        <div className="core-row-none t-body" style={{ position: 'static' }} data-testid="explorer-empty">
          <span>{t(def.emptyRoots.term)}</span>
          {def.emptyRoots.actions.map((a) => <button key={a.term} type="button" className="core-link t-body" onClick={a.run}>{t(a.term)}</button>)}
        </div>
      )}
    </Explorer>
  );
}
